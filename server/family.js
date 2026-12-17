'use strict';
const {randomBytes,randomUUID,createHash,createHmac,timingSafeEqual}=require('node:crypto');
const {configuration,isSignedIn}=require('./merchant-preview');
const {postgres}=require('./postgres');
const hub=require('./owner-hub');
const {sendGmail,GMAIL_ADDRESS}=require('./gmail-mailer');
const hash=v=>createHash('sha256').update(v).digest('hex');
const clean=(v,n)=>{check(typeof v==='string'&&v.trim()&&v.length<=n&&!/[\u0000-\u0008\u000b-\u001f]/.test(v));return v.trim()};
const picture=v=>{if(!v)return '';check(typeof v==='string'&&v.length<=800000&&/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(v));return v};
function check(ok,status=422,reason='invalid'){if(!ok)throw Object.assign(Error(),{status,reason})}
const mailbox=v=>clean(v,254).toLowerCase();
const session='__Host-family';
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 try{
  check(process.env.VERCEL_ENV==='production',404,'missing');
  check(req.method==='POST'&&req.headers.origin==='https://'+req.headers.host&&/^application\/json\b/i.test(req.headers['content-type']||''),403,'denied');
  const b=req.body||{},a=b.action,cfg=configuration(),sql=postgres(cfg.connection),secret=cfg.signingKey;
  const done=(v={ok:true})=>res.json(v);
  if(a==='gallery'){
   const offset=b.offset||0;check(Number.isSafeInteger(offset)&&offset>=0&&offset<=1000000);
   const rows=await sql`select f.review from tsun_hub.family f join tsun_hub.family_tags() t using(oid,slug)
    where status='published' and consent_at is not null order by published_at desc,f.slug limit 4 offset ${offset}`;
   return done({items:rows.map(x=>x.review)});
  }
  if(['orders','detail','invite','revoke','approve','reject','hide'].includes(a)){
   check(isSignedIn(req.headers.cookie,cfg),403,'merchant');
   if(a==='orders')return done({items:await sql`select t.oid,t.slug,t.pet,t.offline,f.status,f.activated is not null as active,
    f.expires>now() as invited from tsun_hub.family_tags() t left join tsun_hub.family f using(oid,slug)
    order by (f.status='pending') desc nulls last,t.created desc`});
   const slug=clean(b.slug,200);
   const [t]=await sql`select t.*,f.target,f.activated,f.review,f.revision,f.status,f.draft,f.expires from tsun_hub.family_tags() t left join tsun_hub.family f using(oid,slug) where t.slug=${slug}`;
   check(t,404,'missing');
   const id=t.oid;
   if(a==='revoke'){
    await sql`update tsun_hub.family set token=null,expires=null,draft=null where slug=${slug} and oid=${id}`;return done()
   }
   if(['approve','reject','hide'].includes(a)){
    const next=a==='approve'?'published':'returned';
    const [u]=await sql`update tsun_hub.family set status=${next},published_at=case when ${next}::text='published' then now() end
     where slug=${slug} and oid=${id} and revision=${clean(b.revision,36)}::uuid and status=${a==='hide'?'published':'pending'} and consent_at is not null returning 1`;
    check(u,409,'stale');return done()
   }
   const order=await hub.lookup(sql,id);
   const editable=!!(t.offline&&t.single_tag&&!t.activated&&!t.review);
   const email=t.target||order.email||'';
   if(a==='detail')return done({email,editable,active:!!t.activated,status:t.status,review:t.review,revision:t.revision,draft:t.draft,expires:t.expires});
   const target=mailbox(b.email);
   check(/^[a-z0-9_.+%-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(target)&&!([GMAIL_ADDRESS,process.env.MERCHANT_EMAIL].filter(Boolean).map(mailbox).includes(target)),422,'email');
   check(editable||target===email,403,'email');
   check(order.links.some(l=>l.slug===slug)||t.paused&&t.offline,404,'missing');
   const token=randomBytes(32).toString('hex'),draft=picture(b.pic);
   const [u]=await sql`insert into tsun_hub.family as f(oid,slug,target,token,expires,draft) values(${id},${slug},${target},${hash(token)},now()+interval '14 days',${draft})
   on conflict(slug) do update set target=excluded.target,token=excluded.token,expires=excluded.expires,draft=excluded.draft,issued=now()
   where f.oid=excluded.oid and (f.target=excluded.target or (f.activated is null and f.review is null)) returning 1`;
   check(u,409,'stale');return done({token});
  }
  check(typeof b.token==='string'&&/^[a-f0-9]{64}$/.test(b.token),404,'missing');
  const key=hash(b.token);
  const [f]=await sql`select t.pet,t.offline,t.single_tag,f.oid,f.slug,f.target,f.activated,f.status,f.revision from tsun_hub.family f join tsun_hub.family_tags() t using(oid,slug) where token=${key} and expires>now()`;
  check(f,404,'missing');
  const {oid:id,slug,target}=f;
  const sign=(...v)=>createHmac('sha256',secret).update(JSON.stringify(['family-v1',key,target,...v])).digest('hex');
  const scope=hash('family-code:'+slug);
  const cookie=String(req.headers.cookie||'').split(';').map(s=>s.trim()).find(x=>x.startsWith(session+'='))?.split('=')[1]?.match(/^(\d{13})\.([0-9a-f]{64})$/);
  const valid=!!cookie&&+cookie[1]>Date.now()&&timingSafeEqual(Buffer.from(cookie[2]),Buffer.from(sign(cookie[1])));
  if(a==='start')return done({pet:f.pet,active:!!f.activated,valid});
  if(a==='request'||a==='verify'){
   check(mailbox(b.email)===target,422,'email');
   if(a==='request')await hub.issue(sql,sign('otp'),scope,target,b.lang==='en',sendGmail);
   else{
    await hub.verify(sql,sign('otp'),scope,target,b.code);
    const until=String(Date.now()+1800000);
    res.setHeader('Set-Cookie',session+'='+until+'.'+sign(until)+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=1800');
   }
   return done()
  }
  check(valid,401,'login');
  if(a==='profile'){
   const [p]=await sql`select public.get_pet_profile(${slug}) as data`;
   check(p?.data,404,'missing');
   return done({owner:p.data.owner_name,phone:p.data.owner_phone,version:p.data.updated_at,email:target,active:!!f.activated});
  }
  if(a==='activate'){
   if(!f.activated){
    const phone=clean(b.phone,40),name=clean(b.owner,80);
    check(/^\+?\d{6,15}$/.test(phone.replace(/[(). -]/g,'')));
    const [saved]=await sql`select tsun_hub.family_activate(${slug},${key},${target},${name},${phone},${clean(b.version,60)}) as ok`;
    check(saved.ok,409,'stale');
   }
   const order=await hub.lookup(sql,id);
   check(order.email===target&&order.links.some(x=>x.slug===slug),409,'stale');
   res.setHeader('Set-Cookie',hub.ownerCookie(secret,id,target));return done({id,slug})
  }
  if(a==='review'){
   const [row]=await sql`select review,status,draft,revision,public.get_pet_profile(slug)->>'breed' as breed from tsun_hub.family where token=${key}`;
   check(row,409,'stale');return done(row)
  }
  if(a==='withdraw'||a==='submit'){
   const revision=b.revision||null;
   let data=null;
   if(a==='submit'){
    check(b.consent===true&&Number.isInteger(b.rating)&&b.rating>=1&&b.rating<=5);
    data=JSON.stringify({name:clean(b.name,80),breed:clean(b.breed,100),words:clean(b.words,600),rating:b.rating,pic:picture(b.pic),date:Date.now()});
   }
   const [saved]=await sql`update tsun_hub.family set draft=null,review=${data}::jsonb,status=${data?'pending':null},
   consent_at=case when ${!!data} then now() end,revision=${randomUUID()},published_at=null
   where token=${key} and expires>now() and revision is not distinct from ${revision}::uuid returning 1`;
   check(saved,409,'stale');return done()
  }
  check(false)
 }catch(e){if(!e.reason)console.error('Family request',String(e.code||'error').slice(0,20));return res.status(e.reason?e.status:503).json({error:e.reason||'unavailable'})}
};