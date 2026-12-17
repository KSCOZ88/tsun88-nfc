'use strict';
const {createHmac}=require('node:crypto');
const {postgres}=require('./postgres');
const {configuration}=require('./merchant-preview');
const {sendGmail}=require('./gmail-mailer');
const ensure=(x,status=422)=>{if(!x)throw Object.assign(Error('invalid'),{status})};
const str=(x,len)=>{ensure(typeof x==='string'&&x.length<=len&&!x.includes('\u0000'));return x.trim()};
function tip(data){
 const record={area:str(data?.area,48),note:str(data.note,260),seen:str(data.seen,16),found:data.found===true};
 ensure(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(record.seen)&&Number.isFinite(Date.parse(record.seen)));
 if(data.point!=null){
  const {lat,lng,accuracy}=data.point;
  ensure([lat,lng].every(Number.isFinite)&&Math.abs(lat)<=85&&Math.abs(lng)<=180);
  record.point={lat,lng,accuracy:Number.isFinite(accuracy)?Math.min(500000,Math.abs(Math.round(accuracy))):null};
 }
 ensure(record.area||record.point);
 if(data.photo){
  record.photo=str(data.photo,190000);
  ensure(/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(record.photo));
 }
 record.received=Date.now();
 return record;
}
// Resolve the same verified, non-paused recipient as the existing NFC notifications.
// Do not send a finder's text, coordinates or photos by email.
async function notify(slug,receipt,found){
 const mailDb=postgres(process.env.PROFILE_SCAN_DATABASE_URL||process.env.PRODUCTION_QUEUE_DATABASE_URL);
 const owner=await require('./profile-scan-alerts').resolveOwner(mailDb,slug,false);
 if(!owner)return;
 const en=owner.lang==='en';
 const url='https://www.8tsun8.com/owner.html?lang='+(en?'en':'zh-Hant')+'&view=profile&order='+encodeURIComponent(owner.order_id)+'#rescue';
 const title=en?(found?'Someone may have found your dog':'New sighting reported'):(found?'有人表示已找到你的狗狗':'收到新的目擊線索');
 const copy=en?'Sign in to your NFC profile and open Tips & map to review the report. Reports are unverified.':'請登入 NFC 檔案，在「線索與地圖」查看詳情。線索由訪客提供，仍需核實。';
 const label=en?'View report':'查看線索';
 const mail={to:[owner.email],subject:'8TSUN8 · '+title,text:title+'\n'+copy+'\n'+url,
 html:'<div style="max-width:480px;margin:auto;padding:26px;background:#e8f5f3;color:#204656;font:16px/1.6 Arial;border-radius:20px"><b>8TSUN8 PET TAG</b><h2>'+title+'</h2><p>'+copy+'</p><a style="display:inline-block;background:#226559;color:#fff;padding:10px 20px;border-radius:24px" href="'+url.replaceAll('&','&amp;')+'">'+label+'</a></div>'};
 const result=await sendGmail(mail,'tsun-lost-'+receipt);
 if(!result.sent)throw Error('mail');
}
async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');
 try{
  ensure(process.env.VERCEL_ENV==='production',404);
  ensure(req.method==='POST'&&req.headers.origin==='https://'+req.headers.host&&/^application\/json\b/i.test(req.headers['content-type']||''),403);
  const cfg=configuration();ensure(cfg.preview===false,404);
  const sql=postgres(cfg.connection),{action,id,data,page=0,fromDirectory}=req.body||{};
  if(action==='directory'){
   ensure(Number.isInteger(page)&&page>=0&&page<50);
   const rows=await sql`with active_list as materialized (
     select trail_id,district,area,seen,thumbnail,opened_at,public.get_pet_profile(slug) as pet
     from tsun_hub.missing_pet where active and listed and trail_id is not null
    ) select trail_id as id,pet->>'pet_name' as name,pet->>'breed' as breed,
      district,area,seen,thumbnail as photo from active_list where pet is not null
      order by opened_at desc,trail_id limit 61 offset ${page*60}`;
   return res.json({pets:rows.slice(0,60),more:rows.length>60});
  }
  ensure(typeof id==='string'&&/^[0-9a-f]{48}$/.test(id),404);
  if(action==='public'){
   const [row]=await sql`with hit as materialized (
     select area,seen,note,district,public.get_pet_profile(slug) as pet
     from tsun_hub.missing_pet where active and trail_id=${id} and (listed or not ${fromDirectory===true}::boolean))
     select area,seen,note,district,pet->>'pet_name' as name,pet->>'breed' as breed,
       pet->>'owner_phone' as phone,pet->>'photo_data' as image from hit where pet is not null`;
   if(row)return res.json({active:true,info:row});
   const [done]=await sql`select pet_name as name from tsun_hub.lost_returned where trail_id=${id}`;
   ensure(done,404);return res.json({active:false,info:done});
  }
  ensure(action==='tip',404);
  const record=tip(data);
  const sender=createHmac('sha256',cfg.signingKey).update(JSON.stringify(['sighting',id,req.headers['x-vercel-forwarded-for']||req.headers['x-real-ip']||req.socket?.remoteAddress||''])).digest('hex');
  const [saved]=await sql`select * from tsun_hub.record_sighting(${id},${sender},${JSON.stringify(record)}::jsonb)`;
  ensure(saved?.result==='ok',saved?.result==='slow'?429:409);
  if(saved.notify_slug){
   const job=notify(saved.notify_slug,saved.receipt,record.found).catch(()=>console.warn('Sighting email not delivered'));
   try{require('@vercel/functions').waitUntil(job)}catch{await job}
  }
  return res.json({ok:true});
 }catch(e){if(!e.status)console.error('Sighting service',String(e.code||'unavailable').slice(0,24));return res.status(e.status||503).json({error:true})}
}
module.exports={handler,tip};