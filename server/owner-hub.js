'use strict';
const {createHmac,randomInt,randomUUID,timingSafeEqual}=require('node:crypto');
const {configuration,isSignedIn,profileLinks}=require('./merchant-preview');
const {postgres}=require('./postgres');
const {sendGmail}=require('./gmail-mailer');
const {loadPaidProduction}=require('./paid-production-assets');
const {onlinePayments}=require('./merchant-order-labels');
const {readSlug}=require('../assets/tsun-profile-url');
const error=(status,code)=>Object.assign(new Error(code),{status,reason:code});
function ensure(test,status=422,code='invalid'){if(!test)throw error(status,code)}
const sign=(key,...parts)=>createHmac('sha256',key).update(JSON.stringify(['owner-v1',...parts])).digest('hex');
const mail=x=>typeof x==='string'?x.trim().toLowerCase():'';
const validMail=x=>x.length<=254&&/^[a-z0-9_.+%-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(x);
const clean=(x,max)=>{ensure(typeof x==='string'&&x.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x));return x.trim()};
const fields={owner_phone:40,owner_name:80,backup_phone:40,backup_owner_name:80,clinic:150,clinic_phone:40,location:200,owner_message:1000,gender:30,neutered:30,breed:100,birth_date:30,coat_marks:300,diet:500,personality:500,profile_language:10};
function profile(input){
 ensure(input&&typeof input==='object'&&Object.keys(input).every(k=>Object.hasOwn(fields,k)||k==='photo_data'));
 const out=Object.fromEntries(Object.entries(fields).map(([k,max])=>[k,clean(input[k],max)]));
 ensure(['zh-Hant','en'].includes(out.profile_language));
 for(const n of [out.owner_phone,out.backup_phone||out.owner_phone])ensure(/^\+?\d{6,15}$/.test(n.replace(/[(). -]/g,'')));
 if(input.photo_data){
  const pic=clean(input.photo_data,1200000);
  ensure(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(pic));out.photo_data=pic;
 }
 return out;
}
function shipping(d){
 ensure(d&&Number.isInteger(d.stage)&&d.stage>=0&&d.stage<=5);
 const carrier=clean(d.carrier,90),number=clean(d.number,90);
 ensure(d.stage<4||carrier&&number);
 return {stage:d.stage,carrier,number};
}
async function lookup(sql,id,paid=loadPaidProduction){
 const tags=await sql`select * from tsun_hub.bound(${id})`;
 const [m]=await sql`select profile_slugs,order_details,notification_message->'delivery'->>'customerEmail' as email from public.tsun_merchant_orders where merchant_order_id=${id}`;
 const [r]=m?[]:await sql`select payment_provider,profiles from public.tsun_order_reviews where merchant_order_id=${id}`;
 let provider=r?.payment_provider||tags[0]?.provider,language=m?.order_details?.language;
 let email=mail(m?.email||m?.order_details.customerEmail),urls=[];
 if(m){
  urls=profileLinks(m,'https://www.8tsun8.com',false);
  if(m.profile_slugs.length===1&&tags.some(x=>x.slug===m.profile_slugs[0])){
   const [claim]=await sql`select target from tsun_hub.family where oid=${id} and slug=${m.profile_slugs[0]} and activated is not null`;
   if(claim)email=claim.target;
  }
 }
 else if(r||!tags.length){
  provider=r?.payment_provider||(await onlinePayments(id)).find(x=>x.status==='paid')?.provider;
  ensure(provider,404,'missing');
  const info=await paid(provider,id);language=info.language;email=mail(info.delivery?.customerEmail);urls=r?.profiles||[];
 }else email=mail(tags[0].mail);
 const links=tags.filter(row=>m?m.profile_slugs.includes(row.slug):r?row.provider===r.payment_provider:mail(row.mail)===email).map(row=>{
  const link=urls.find(x=>{try{const u=new URL(x.url);return ['www.8tsun8.com','8tsun8.com'].includes(u.hostname)&&u.protocol==='https:'&&readSlug(u)===row.slug}catch{return false}});
  return {slug:row.slug,name:row.pet,url:link?.url||'https://www.8tsun8.com/lucky88.html?p='+row.slug};
 });
 return {links,email,offline:!!m,language,provider:m?null:provider};
}
const cookieName='__Host-tsun_owner';
function authorized(cookie,secret,id,email){
 const value=String(cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='));
 const m=value?.split('=')[1]?.match(/^(\d{13})\.([a-f0-9]{64})$/);
 return !!m&&Number(m[1])>Date.now()&&timingSafeEqual(Buffer.from(m[2]),Buffer.from(sign(secret,'session',id,email,m[1])));
}
async function issue(sql,secret,scope,target,en,send){
 const code=String(randomInt(10000000,100000000));
 const proof=sign(secret,'code',scope,target,code);
 await sql`delete from tsun_hub.challenges where issued<now()-interval '1 day'`;
 const [row]=await sql`insert into tsun_hub.challenges as c(scope,proof) values(${scope},${proof})
 on conflict(scope) do update set issued=now(),proof=excluded.proof,attempts=0,
 sends=case when c.hour_start<now()-interval '1 hour' then 1 else c.sends+1 end,
 hour_start=case when c.hour_start<now()-interval '1 hour' then now() else c.hour_start end
 where c.issued<now()-interval '60 seconds' and (c.sends<5 or c.hour_start<now()-interval '1 hour') returning 1`;
 ensure(row,429,'slow');
 const subject=en?'8TSUN8 · Verification code':'8TSUN8 · 驗證碼';
 const text=en?'Your code is '+code+'. It expires in 10 minutes. Do not share it. If you did not request this, ignore this email.':'你的驗證碼是 '+code+'，10 分鐘內有效。請勿轉交他人。如非本人操作，請忽略此電郵。';
 ensure((await send({to:[target],subject,text,html:'<p>'+text+'</p>'},'owner-'+randomUUID())).sent,503,'unavailable');
}
async function verify(sql,secret,scope,target,code){
 ensure(typeof code==='string'&&/^\d{8}$/.test(code),401,'code');
 const proof=sign(secret,'code',scope,target,code);
 const [row]=await sql`update tsun_hub.challenges set attempts=case when proof=${proof} then 5 else attempts+1 end
 where scope=${scope} and issued>now()-interval '10 minutes' and attempts<5 returning proof=${proof} as ok`;
 ensure(row?.ok,401,'code');
}
function make({config=configuration,connect=postgres,resolve=lookup,send=sendGmail}={}){
 return async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Robots-Tag','noindex');
 try{
  const cfg=config();ensure(cfg.preview===false,404,'missing');
  ensure(req.method==='POST'&&req.headers.origin==='https://'+req.headers.host&&/^application\/json\b/i.test(req.headers['content-type']||''),403,'denied');
  const b=req.body||{},id=b.id,action=b.action,admin=b.merchant===true;
  if(action==='missingPublic'){
   ensure(typeof b.slug==='string'&&/^[a-zA-Z0-9_-]{1,200}$/.test(b.slug));
   const db=connect(cfg.connection);
   const [report]=await db`select active,area,seen,note,trail_id as id from tsun_hub.missing_pet where slug=${b.slug} and active`;
   return res.json(report||{active:false});
  }
  const clear=c=>res.setHeader('Set-Cookie',cookieName+'='+c+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+(c?1800:0));
  if(action==='logout'){clear('');return res.json({ok:true})}
  ensure(typeof id==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(id));
  if(admin)ensure(isSignedIn(req.headers.cookie,cfg),403,'merchant');
  if(action==='ship')ensure(admin,403,'denied');
  const secret=cfg.signingKey;
  const login=['request','verify'].includes(action);
  if(!admin&&!login)ensure(req.headers.cookie?.includes(cookieName+'='),401,'login');
  const sql=connect(cfg.connection);
  const {email,links,offline,language,provider}=await resolve(sql,id);
  const scope=sign(secret,'login',id);
  if(login){
   ensure(validMail(email)&&email===mail(b.email),404,'missing');
   if(action==='request')await issue(sql,secret,scope,email,b.lang==='en',send);
   else {
    await verify(sql,secret,scope,email,b.code);
    const expiry=String(Date.now()+1800000);
    clear(expiry+'.'+sign(secret,'session',id,email,expiry));
   }
   return res.json({ok:true});
  }
  ensure(admin||authorized(req.headers.cookie,secret,id,email),401,'login');
  if(action==='ship'){
   const d=shipping(b.data);
   await require('./dispatch').saveDispatch({sql,id,d,email,language,provider,send,retry:b.retry});
  }
  const slug=b.slug||links[0]?.slug;
  if(slug)ensure(links.some(x=>x.slug===slug),403,'denied');
  if(['sightingCount','sightingList'].includes(action)){
   ensure(slug&&b.slug===slug&&!admin&&typeof b.trail==='string'&&/^[0-9a-f]{48}$/.test(b.trail),403,'denied');
   const [summary]=await sql`select m.active,(select status from tsun_hub.ig_requests where id=m.trail_id) as ig_status,(select count(*)::int from tsun_hub.lost_tips t where t.trail_id=m.trail_id) as total
    from tsun_hub.missing_pet m where m.slug=${slug} and m.trail_id=${b.trail} and m.active`;
   if(!summary)return res.json({active:false,total:0,tips:[]});
   if(action==='sightingCount')return res.json(summary);
   const page=b.page??0;ensure(Number.isInteger(page)&&page>=0&&page<1000);
   const rows=await sql`select t.content from tsun_hub.lost_tips t join tsun_hub.missing_pet m on m.trail_id=t.trail_id
    where m.slug=${slug} and m.active and t.trail_id=${b.trail}
    order by t.created desc,t.tip_id limit 16 offset ${page*16}`;
   return res.json({...summary,tips:rows.map(x=>x.content)});
  }
  if(action==='missing'){
   ensure(slug&&b.slug===slug&&!admin,403,'denied');
   const d=b.data;
   ensure(typeof d?.active==='boolean');
   const area=d.active?clean(d.area,48):'',seen=d.active?clean(d.seen,16):'',note=d.active?clean(d.note,90):'';
   ensure(!seen||/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(seen)&&Number.isFinite(Date.parse(seen)));
   const listed=d.active&&d.listed===true,district=listed?clean(d.district,32):'',thumb=listed?clean(d.thumb||'',11500):'';
   ensure(!listed||require('../scripts/lost-districts.js').some(([code])=>code===district));
   ensure(!thumb||/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(thumb));
   if(d.id!=null)ensure(typeof d.id==='string'&&/^[0-9a-f]{48}$/.test(d.id));
   const newId=require('node:crypto').randomBytes(24).toString('hex');
   const save=require("./instagram-review").save(sql,{area,note,seen,instagram:d.active&&d.instagram===true,igPhoto:d.igPhoto});
   const [report]=d.id?await save`update tsun_hub.missing_pet set active=${d.active},area=${area},seen=${seen},note=${note},
    listed=${listed},district=${district},thumbnail=${thumb} where slug=${slug} and active and trail_id=${d.id}
    returning slug,active,area,seen,note,listed,district,coalesce(trail_id,${d.id}::text) as id`:
    d.active?await save`insert into tsun_hub.missing_pet as m(slug,active,area,seen,note,listed,district,thumbnail,trail_id)
    values(${slug},true,${area},${seen},${note},${listed},${district},${thumb},${newId})
    on conflict(slug) do update set active=true,area=excluded.area,seen=excluded.seen,note=excluded.note,
    listed=excluded.listed,district=excluded.district,thumbnail=excluded.thumbnail,trail_id=excluded.trail_id,opened_at=now()
    where not m.active returning slug,active,area,seen,note,listed,district,trail_id as id`:[];
   ensure(report,409,'stale');
   delete report.slug;if(!report.active)report.id=null;report.instagram=report.ig_status!=="withdrawn";return res.json(report);
  }
  if(['notify','save'].includes(action)){
   ensure(slug&&validMail(mail(b.email)));
   const target=mail(b.email),change=sign(secret,'notify',id,slug);
   if(action==='notify'){
    await issue(sql,secret,change,target,b.lang==='en',send);return res.json({ok:true});
   }
   const data=profile(b.data);
   const [prior]=await sql`select tsun_hub.recipient(${id},${slug}) as address`;
   const changed=target!==mail(prior.address||email);
   if(changed&&target!==email)await verify(sql,secret,change,target,b.code);
   ensure(typeof b.version==='string'&&Number.isFinite(Date.parse(b.version)));
   const [saved]=await sql`select tsun_hub.save(${id},${slug},${b.version},${JSON.stringify(data)}::jsonb,${changed?target:null}) as ok`;
   ensure(saved?.ok,409,'stale');
  }else ensure(['read','ship'].includes(action));
  const [order]=await sql`select stage,carrier,tracking as number,stamp as time from tsun_hub.shipping where oid=${id}`;
  const [pet]=slug?await sql`select public.get_pet_profile(${slug}) as data,tsun_hub.recipient(${id},${slug}) as address`:[];
  if(order)await require('./dispatch').annotate(sql,id,order,admin);
  if(order&&!admin&&order.stage<4){order.carrier='';order.number=''}
  const [missing]=slug?await sql`select active,area,seen,note,listed,district,trail_id as id,(select status from tsun_hub.ig_requests where id=m.trail_id) as ig_status from tsun_hub.missing_pet m where slug=${slug} and active`:[];
  if(missing)missing.instagram=!!missing.ig_status&&missing.ig_status!=="withdrawn";
  return res.json({missing,links,slug,offline,order:order||{stage:0,carrier:'',number:''},pet:pet?.data,email:pet?.address||email});
 }catch(e){if(!e.reason)console.error('Owner hub',String(e.code||'error').slice(0,30));
 return res.status(e.reason?e.status:503).json({error:e.reason||'unavailable'})}
 };
}
function ownerCookie(secret,id,email){
 const expiry=String(Date.now()+1800000);
 return cookieName+'='+expiry+'.'+sign(secret,'session',id,email,expiry)+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=1800';
}
module.exports={ownerCookie,make,handler:make(),profile,shipping,lookup,authorized,issue,verify};
