'use strict';
const {randomBytes,createHash}=require('node:crypto');
const {postgres}=require('./postgres');
const hash=x=>createHash('sha256').update(x).digest('hex');
const key=()=>randomBytes(24).toString('hex');
const districts=new Set(require('../scripts/lost-districts.js').map(d=>d[0]));
const scope=hash(process.env.VERCEL_URL||process.env.VERCEL_GIT_COMMIT_SHA||'local');
let init;
async function setup(db){
 await db`create schema if not exists tsun_trail_preview`;
 await db`create table if not exists tsun_trail_preview.cases(
 id text primary key, owner_hash text not null, created timestamptz default now(),
 active boolean default true, info jsonb not null, tips jsonb default '[]'::jsonb)`;
}
function check(ok,status=422){if(!ok)throw Object.assign(Error(),{status})}
function str(v,n){check(typeof v==='string'&&v.length<=n);return v.trim()}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 try{
  check(process.env.VERCEL_ENV==='preview',404);
  check(req.method==='POST'&&req.headers.origin==='https://'+req.headers.host&&/^application\/json\b/.test(req.headers['content-type']||''),403);
  const {action,id,secret,data}=req.body||{};
  const db=postgres(process.env.DATABASE_URL||process.env.POSTGRES_URL);
  await (init ||= setup(db).catch(e=>{init=null;throw e}));
  const ig=require('./instagram-review');
  if(['igList','igReview','igAsset'].includes(action))return await ig.review(db,req,res);
  await ig.prepare(db);
  if(action==='directory'){
   // Only the public summary for explicitly listed, active reports in this preview.
   const pets=await db`select id,info->>'name' as name,info->>'breed' as breed,
     info->>'district' as district,info->>'area' as area,info->>'seen' as seen,
     info->>'thumb' as photo
    from tsun_trail_preview.cases
    where active and created>now()-interval '48 hours' and info->'listed'='true'::jsonb
    and info->>'directoryScope'=${scope}
    order by nullif(info->>'seen','') desc nulls last,created desc limit 300`;
   return res.json({pets});
  }
  if(action!=='start')check(typeof id==='string'&&/^[a-f0-9]{48}$/.test(id));
  const auth=hash(typeof secret==='string'?secret:'');
  if(['start','edit','tip'].includes(action)){
   const info={area:str(data?.area,48),note:str(data.note,action==='tip'?260:90),seen:str(data.seen,16)};
   check(!info.seen||/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(info.seen)&&Number.isFinite(Date.parse(info.seen)));
   if(action!=='tip'){
    info.name=str(data.name,48)||'Lucky';info.breed=str(data.breed||'',64);
    info.listed=data.listed===true;
    info.district=info.listed?str(data.district,32):'';
    info.directoryScope=info.listed?scope:'';
    info.thumb='';info.image='';
    if(info.listed){
     check(districts.has(info.district));
     for(const [k,max] of [['thumb',11500],['image',175000]]){
      if(!data[k])continue;
      const img=str(data[k],max);
      check(/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(img));
      info[k]=img;
     }
    }
   }
   if(action==='start'){
    const token=key(),code=key();
    await db`delete from tsun_trail_preview.cases where created < now()-interval '48 hours'`;
    const [ok]=await ig.save(db,{...info,instagram:data.instagram,igPhoto:data.igPhoto})`insert into tsun_trail_preview.cases(id,owner_hash,info)
      select ${code},${hash(token)},${JSON.stringify(info)}::jsonb where (select count(*) from tsun_trail_preview.cases)<300 returning id`;
    check(ok,429);return res.json({id:code,secret:token,ig_status:ok.ig_status});
   }
   if(action==='edit'){
    const [ok]=await ig.save(db,{...info,instagram:data.instagram,igPhoto:data.igPhoto})`update tsun_trail_preview.cases set info=info||${JSON.stringify(info)}::jsonb where id=${id} and owner_hash=${auth} and active and created>now()-interval '48 hours' returning id`;
    check(ok,409);return res.json({ok:true,ig_status:ok.ig_status});
   }
   if(data.point!=null){
    const {lat,lng,accuracy}=data.point;
    check([lat,lng].every(Number.isFinite)&&Math.abs(lat)<=85&&Math.abs(lng)<=180);
    info.point={lat,lng,accuracy:Number.isFinite(accuracy)?Math.abs(Math.round(accuracy)):null};
   }
   check(info.seen&&(info.area||info.point));
   if(data.photo){
    check(typeof data.photo==='string'&&data.photo.length<=190000&&/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(data.photo));
    info.photo=data.photo;
   }
   info.found=data.found===true;
   info.received=Date.now();
   const [ok]=await db`update tsun_trail_preview.cases set tips=tips||${JSON.stringify([info])}::jsonb
    where id=${id} and active and created>now()-interval '48 hours' and jsonb_array_length(tips)<16
    and coalesce((tips->-1->>'received')::bigint,0)<${Date.now()-3000} returning id`;
   check(ok,409);return res.json({ok:true});
  }
  if(action==='close'){
   const [ok]=await ig.save(db,{})`update tsun_trail_preview.cases set active=false,info=jsonb_build_object('name',info->>'name'),tips='[]'::jsonb where id=${id} and owner_hash=${auth} returning id`;
   check(ok,403);return res.json({ok:true});
  }
  check(['public','count','list'].includes(action));
  const [row]=await db`select active, case when ${action}::text='public' then info-'thumb'-'directoryScope' end as info, owner_hash=${auth} as mine,
    case when owner_hash=${auth} and ${action}::text='list' then tips end as tips,
    case when owner_hash=${auth} then jsonb_array_length(tips) end as total
    from tsun_trail_preview.cases where id=${id} and created>now()-interval '48 hours'`;
  check(row,404);
  if(action==='public'){
   if(req.body.fromDirectory===true&&row.active)check(row.info.listed===true,404);
   return res.json({active:row.active,info:row.info});
  }
  check(row.mine,403);const [igRow]=await db`select status from tsun_trail_preview.ig_requests where id=${id} and scope=${scope}`;return res.json({ig_status:igRow?.status||"withdrawn",active:row.active,tips:row.tips,total:row.total});
 }catch(e){if(!e.status)console.error('Trail preview',e.code||'error');return res.status(e.status||503).json({error:true})}
};