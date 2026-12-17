'use strict';
const hub=require('./owner-hub');
const {configuration,isSignedIn}=require('./merchant-preview');
const {onlinePayments}=require('./merchant-order-labels');
const {onlineStart}=require('./merchant-sales');
const {postgres}=require('./postgres');
const {sendGmail}=require('./gmail-mailer');
const {createHmac}=require('node:crypto');
const price={phone:168,lost:228,again:388};
const guard=(ok,reason='invalid',status=422)=>{if(!ok)throw Object.assign(Error(reason),{reason,status})};
async function candidates(sql,email){
 const local=await sql`select distinct m.merchant_order_id as id from public.tsun_merchant_orders m
 left join tsun_hub.family f on f.oid=m.merchant_order_id and f.activated is not null
 where lower(f.target)=${email} or lower(m.notification_message->'delivery'->>'customerEmail')=${email}
 or lower(m.order_details->>'customerEmail')=${email} limit 30`;
 const db=require('@neondatabase/serverless').neon(process.env.DATABASE_URL);
 const batches=await Promise.all(['stripe','paypal','airwallex'].map(async provider=>{
 const status=provider==='paypal'?'payment_status':'status';
 try{return await db.query("select distinct merchant_order_id as id from tsun_"+provider+"_orders where "+status+"='paid' and (lower(email)=$1 or lower(order_snapshot->>'customerEmail')=$1) limit 30",[email])}
 catch(e){if(e.code==='42P01')return [];throw e}
 }));
 return [...new Set([...local,...batches.flat()].map(x=>x.id))].filter(x=>/^[\w-]{1,120}$/.test(x)).slice(0,30);
}
async function eligible(sql,id,o){
 const [l]=await sql`select label,offline_status from public.tsun_merchant_order_labels where merchant_order_id=${id}`;
 const [job]=await sql`select status from public.tsun_production_jobs where merchant_order_id=${id} and status in ('cancelled','canceled','refunded','test') limit 1`;
 if(job||/^test[-_]/i.test(id)||l?.label==='test'||!o.links.length)return false;
 if(o.offline){
 const [f]=await sql`select 1 from tsun_hub.family where oid=${id} and activated is not null and lower(target)=${o.email} and slug=${o.links[0].slug}`;
 return !!f&&o.links.length===1&&l?.label==='offline'&&l.offline_status==='paid';
 }
 return (!l||l.label==='online')&&(await onlinePayments(id)).some(p=>p.status==='paid'&&p.amount_cents>0&&new Date(p.created_at)>=new Date(onlineStart)&&(!o.provider||p.provider===o.provider));
}
async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 try{
 const cfg=configuration(),secret=cfg.signingKey;
 guard(cfg.preview===false&&req.method==='POST'&&req.headers.origin==='https://'+req.headers.host&&/^application\/json\b/i.test(req.headers['content-type']||''),'denied',403);
 const b=req.body||{}, {action,id}=b,sql=postgres(cfg.connection);
 const sign=(...x)=>createHmac('sha256',secret).update(JSON.stringify(['care',...x])).digest('hex');
 const done=data=>res.json(data||{ok:true});
 if(['list','move'].includes(action)){
 guard(isSignedIn(req.headers.cookie,cfg),'merchant',403);
 if(action==='move'){
 guard(typeof b.ref==='string'&&/^[a-f0-9-]{36}$/.test(b.ref)&&[1,2,3].includes(b.stage));
 const n=b.stage;
 const [row]=await sql`update tsun_hub.care_cases set stage=${n},started=case when ${n}::int=1 then now() else started end,closed=case when ${n}::int>=2 then now() else null end where ref=${b.ref}::uuid and (stage+1=${n} and stage<2 or stage<2 and ${n}::int=3) returning ref`;
 guard(row,'stale',409);
 }
 return done({cases:await sql`select * from tsun_hub.care_cases order by stage<2 desc,created desc`});
 }
 if(['recover','find','choose'].includes(action)){
 const mail=String(b.email||'').trim().toLowerCase();
 guard(mail.length<=254&&/^[a-z0-9_.+%-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(mail));
 const scope=sign('recover',mail);
 if(action==='recover'){
 if((await candidates(sql,mail)).length)await hub.issue(sql,secret,scope,mail,b.lang==='en',sendGmail);
 return done();
 }
 if(action==='find'){
 await hub.verify(sql,secret,scope,mail,b.code);
 const orders=[],expires=Date.now()+600000;
 for(const oid of await candidates(sql,mail)){
 try{if((await hub.lookup(sql,oid)).email===mail)orders.push({id:oid,expires,key:sign(oid,mail,expires)})}catch(e){if(e.reason!=='missing')throw e}
 }
 return done({orders});
 }
 guard(typeof id==='string'&&Number.isSafeInteger(b.expires)&&b.expires>Date.now()&&b.key===sign(id,mail,b.expires),'login',401);
 guard((await hub.lookup(sql,id)).email===mail,'login',401);
 res.setHeader('Set-Cookie',hub.ownerCookie(secret,id,mail));return done();
 }
 guard(['read','submit'].includes(action)&&typeof id==='string'&&/^[\w-]{1,120}$/.test(id));
 guard(req.headers.cookie?.includes('__Host-tsun_owner='),'login',401);
 const o=await hub.lookup(sql,id),email=o.email;
 guard(email&&hub.authorized(req.headers.cookie,secret,id,email),'login',401);
 const ok=await eligible(sql,id,o);
 let created;
 if(action==='submit'){
 const {kind,slug}=b;
 guard(ok&&Object.hasOwn(price,kind)&&typeof kind==='string'&&o.links.some(x=>x.slug===slug),'ineligible',403);
 const phone=kind==='phone'?String(b.phone||'').replace(/[ ()-]/g,''):'';
 guard(kind!=='phone'||/^\+?\d{6,15}$/.test(phone));
 [created]=await sql`insert into tsun_hub.care_cases(oid,slug,email,kind,phone,pause,price) values(${id},${slug},${email},${kind},${phone},${kind==='lost'&&b.pause===true},${price[kind]}) on conflict do nothing returning ref`;
 guard(created,'duplicate',409);
 }
 const cases=await sql`select * from tsun_hub.care_cases where oid=${id} and email=${email} order by created desc`;
 return done({ok,links:o.links.map(({name,slug})=>({name,slug})),cases,created:created?.ref});
 }catch(e){return res.status(e.reason?e.status:503).json({error:e.reason||'unavailable'})}
}
module.exports={handler,eligible};
