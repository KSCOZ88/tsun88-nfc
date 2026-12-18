'use strict';
const {randomBytes,createHash}=require('node:crypto');
const preview=process.env.VERCEL_ENV==='preview';
const scope=preview?createHash('sha256').update(process.env.VERCEL_URL||process.env.VERCEL_GIT_COMMIT_SHA||'local').digest('hex'):'live';
const table=preview?'tsun_trail_preview.ig_requests':'tsun_hub.ig_requests';
const rev=()=>randomBytes(16).toString('hex');
const ensure=(ok,status=422)=>{if(!ok)throw Object.assign(Error(),{status})};
let ready;
async function prepare(db){
 if(!preview)return;
 await (ready||=(async()=>{
  await db`create schema if not exists tsun_trail_preview`;
  await db`create table if not exists tsun_trail_preview.ig_requests(
   id text primary key,scope text not null,status text not null,revision text not null,payload jsonb not null,
   removal boolean not null default false,updated timestamptz not null default now())`;
  await db`delete from tsun_trail_preview.ig_requests where updated<now()-interval '48 hours'`;
 })().catch(e=>{ready=null;throw e}));
}
// Wrap the existing owner-authorised write so a failed save cannot create a request.
// Only fixed SQL identifiers and server-side SQL literals are concatenated.
function save(db,details){
 const wants=details.instagram===true;
 if(wants)ensure(details.area&&details.area.trim());
 const payload=wants?{area:details.area,seen:details.seen,note:details.note}:{}; 
 if(wants&&preview)Object.assign(payload,{name:details.name,breed:details.breed});
 const picture=wants&&details.igPhoto;
 if(picture){
  ensure(typeof picture==='string'&&picture.length<=175000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(picture));
  payload.photo=picture;
 }
 return (strings,...values)=>{
  const parts=[...strings];parts[0]='with saved as ('+parts[0];
  parts[parts.length-1]+= `), requested as (select id, `;
  parts.push(`::jsonb`+(preview||!wants?'':` || jsonb_build_object('name',public.get_pet_profile(slug)->>'pet_name','breed',public.get_pet_profile(slug)->>'breed')`)+` as snapshot from saved),
  change as (insert into ${table} as old(id,scope,status,revision,payload)
   select id,`,',',',',`,snapshot from requested where `,`::boolean or exists(select 1 from ${table} q where q.id=requested.id)
   on conflict(id) do update set
   removal=old.removal or (old.status='posted' and (excluded.status='withdrawn' or old.payload<>excluded.payload)),
   status=case when excluded.status='withdrawn' then 'withdrawn'
    when old.status<>'withdrawn' and old.payload=excluded.payload then old.status else 'pending' end,
   payload=case when excluded.status='withdrawn' then '{}'::jsonb else excluded.payload end,
   revision=excluded.revision,updated=now()
   returning status)
   select saved.*, coalesce((select status from change),'withdrawn') as ig_status from saved`);
  return db(parts,...values,JSON.stringify(payload),scope,wants?'pending':'withdrawn',rev(),wants);
 };
}
async function review(db,req,res){
 const cfg=require('./merchant-preview').configuration();
 ensure(!cfg.feedbackOnly&&require('./merchant-preview').isSignedIn(req.headers.cookie,cfg),403);
 await prepare(db);
 const {action,id,revision,decision}=req.body;
 const query=(strings,...params)=>db(strings.map(x=>x.replaceAll('@queue',table)),...params);
 if(action==='igAsset'){
  const [row]=await query`select payload from @queue where id=${id} and scope=${scope} and revision=${revision} and not removal and status in ('approved','pending','posted') and (scope='live' or updated>now()-interval '48 hours')`;
  ensure(row,409);return res.json(row.payload);
 }
 if(action==='igReview'){
  ensure(/^[0-9a-f]{48}$/.test(id)&&/^[0-9a-f]{32}$/.test(revision));
  const from=new Map([['approved','pending'],['declined','pending'],['posted','approved']]).get(decision);
  ensure(from||decision==='removed');
  const [ok]=decision==='removed'?await query`update @queue set removal=false,revision=${rev()},updated=now() where id=${id} and scope=${scope} and removal and revision=${revision} returning id`:
   await query`update @queue set status=${decision},revision=${rev()},updated=now() where id=${id} and scope=${scope} and not removal and status=${from} and revision=${revision} returning id`;
  ensure(ok,409);
 }else ensure(action==='igList');
 const items=await query`select id,revision,status,removal,updated,payload-'photo' as details from @queue
   where scope=${scope} and (status<>'withdrawn' or removal) and (scope='live' or updated>now()-interval '48 hours')
   order by removal desc,(status='pending') desc,updated desc`;
 return res.json({items});
}
module.exports={save,prepare,review,scope};
