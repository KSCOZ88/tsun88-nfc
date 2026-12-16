'use strict';
const {createHash}=require('node:crypto');
const {message}=require('./parcel-view');
const {loadImage}=require('./order-review');
const {loadPaidProductionImage,loadPaidProduction}=require('./paid-production-assets');
const fingerprint=(id,d)=>createHash('sha256').update(JSON.stringify([id,d.carrier.toLowerCase().replace(/\s/g,''),d.number.toUpperCase().replace(/\s/g,'')])).digest('hex');
// The order endpoint times out after 60s. Never retry automatically: SMTP
// may already have accepted a message whose final database update was lost.
const staleAfterSeconds=300;
async function claimNotice(sql,id,d,fp,retry){
 if(retry && typeof retry==='object'){
  const {action,attempt}=retry;
  if(!['resend','verified'].includes(action)||typeof attempt!=='string'||
     !(d.stage===4||d.stage===5&&action==='verified'))return;
  // A recovery request cannot change the shipment, revive a superseded
  // attempt, or send again after the merchant has confirmed delivery.
  const [row]=await sql`with shipment as (
    select oid from tsun_hub.shipping where oid=${id} and stage=${d.stage}
    and carrier=${d.carrier} and tracking=${d.number} for update
   )
   update tsun_hub.parcel_mail set status=${action==='verified'?'sent':'sending'},started=clock_timestamp()
   where oid in (select oid from shipment) and fingerprint=${fp} and status='sending'
   and extract(epoch from started)::text=${attempt}
   and extract(epoch from clock_timestamp()-started)>=${staleAfterSeconds}
   returning extract(epoch from started)::text as attempt`;
  if(action==='resend')return row;
  return;
 }
 const update=sql`insert into tsun_hub.shipping(oid,stage,carrier,tracking) values(${id},${d.stage},${d.carrier},${d.number})
  on conflict(oid) do update set stage=excluded.stage,carrier=excluded.carrier,tracking=excluded.tracking,stamp=clock_timestamp()`;
 if(d.stage!==4){await update;return}
 const claim=sql`insert into tsun_hub.parcel_mail as m(oid,fingerprint,status) values(${id},${fp},'sending')
  on conflict(oid,fingerprint) do update set status='sending',started=clock_timestamp()
  where m.status='failed' and ${retry===true} returning extract(epoch from started)::text as attempt`;
 const [,claims]=await sql.transaction([update,claim]);
 return claims[0];
}
async function saveDispatch({sql,id,d,email,language,provider,send,retry}){
 const fp=fingerprint(id,d);
 const claim=await claimNotice(sql,id,d,fp,retry);
 if(!claim)return;
 let status='failed';
 try{
  if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email))throw Error('no order email');
  if(!language&&provider)language=(await loadPaidProduction(provider,id))?.language;
  if(!['en','zh-Hant'].includes(language))throw Error('unknown order language');
  let png;
  try{png=await loadImage(sql,id,'1','front')}catch{
   if(provider)try{png=await loadPaidProductionImage(provider,id,'1','print_front')}catch{}
  }
  const attachments=png?.length&&png.length<=6*1024*1024?[{filename:'8TSUN8.png',content:Buffer.from(png).toString('base64'),content_type:'image/png',content_id:'tag-front@8tsun8.com'}]:[];
  const mail=message({id,carrier:d.carrier,number:d.number,en:language==='en',image:attachments.length?'cid:tag-front@8tsun8.com':''});
  const result=await send({...mail,to:[email],attachments},'dispatch-'+fp);
  if(result?.sent)status='sent';
 }catch{console.warn('Shipping notice not confirmed')}
 await sql`update tsun_hub.parcel_mail set status=${status} where oid=${id} and fingerprint=${fp}
  and status='sending' and extract(epoch from started)::text=${claim.attempt}`;
}
async function annotate(sql,id,order,admin){
 order.history=await sql`select stage,max(stamp) as time from tsun_hub.parcel_events where oid=${id} and stage<=${order.stage} group by stage order by stage`;
 if(admin&&order.stage>=4){
  const [row]=await sql`select status,extract(epoch from started)::text as attempt,
   extract(epoch from clock_timestamp()-started)>=${staleAfterSeconds} as expired
   from tsun_hub.parcel_mail where oid=${id} and fingerprint=${fingerprint(id,order)}`;
  if(row?.status==='sending'&&row.expired){
   order.notice='unconfirmed';
   order.noticeAttempt=row.attempt;
  }else order.notice=row?.status;
 }
}
module.exports={saveDispatch,annotate};