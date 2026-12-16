'use strict';
const {createHash}=require('node:crypto');
const {neon}=require('@neondatabase/serverless');
const {onlineStart}=require('./merchant-sales');
const sources=['instagram','facebook','google','whatsapp','wechat','tiktok','direct','other'];
const digest=s=>createHash('sha256').update(s).digest('hex');
let ready;
async function init(sql){
 // Same production-only database and lazy schema lifecycle as the payment stores.
 if(!ready)ready=(async()=>{
  await sql`create table if not exists tsun_shop_visits(
    visit text primary key, channel text not null, step smallint not null check(step between 1 and 8),
    started timestamptz not null default now())`;
  await sql`create index if not exists tsun_visits_time on tsun_shop_visits(started)`;
  await sql`create table if not exists tsun_shop_links(
    token text primary key, visit text not null references tsun_shop_visits(visit) on delete cascade)`;
  await sql`create index if not exists tsun_links_visit on tsun_shop_links(visit)`;
 })().catch(e=>{ready=null;throw e});
 return ready;
}
function valid(b){
 return b&&typeof b.id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(b.id)&&
 sources.includes(b.source)&&Number.isInteger(b.stage)&&b.stage>=1&&b.stage<=8&&
 (b.order===''||(b.stage===8&&typeof b.order==='string'&&/^[0-9a-f]{64}$/.test(b.order)))&&Object.keys(b).length===4;
}
async function save(sql,b){
 const visit=digest(b.id);
 await sql`insert into tsun_shop_visits(visit,channel,step) values(${visit},${b.source},${b.stage})
 on conflict(visit) do update set step=excluded.step where tsun_shop_visits.step<excluded.step`;
 if(b.order)await sql`insert into tsun_shop_links(token,visit) values(${b.order},${visit}) on conflict do nothing`;
}
async function track(req,res){
 res.setHeader('Cache-Control','no-store');
 if(process.env.VERCEL_ENV!=='production')return res.status(204).end();
 const origin=req.headers.origin;
 if(req.method!=='POST'||!['https://www.8tsun8.com','https://8tsun8.com'].includes(origin)||
    !req.headers['content-type']?.startsWith('application/json')||!valid(req.body))return res.status(400).end();
 try{
  const sql=neon(process.env.DATABASE_URL);
  await init(sql);await save(sql,req.body);
  if(Math.random()<.01)await sql`delete from tsun_shop_visits where started<now()-interval '92 days'`;
 }catch{console.error('Shop visit unavailable');return res.status(503).end();}
 return res.status(204).end();
}
function bounds(period,time=Date.now()){
 const today=new Date(time+8*3600000).toISOString().slice(0,10);
 if(!['1','7','30','month','90'].includes(period))throw Object.assign(new Error('invalid_period'),{status:422,code:'invalid_period'});
 const from=period==='month'?today.slice(0,8)+'01':new Date(Date.parse(today)-(Number(period)-1)*86400000).toISOString().slice(0,10);
 return {from,to:today};
}
async function eligible(db,records,from){
 const minimal=records.filter(r=>!r.merchant_order_id.startsWith('TEST-')&&Date.parse(r.created_at)>=Math.max(Date.parse(onlineStart),Date.parse(from+'T00:00:00+08:00')))
  .map(r=>({merchant_order_id:r.merchant_order_id,status:r.status,method:r.method||r.provider,cents:r.amount_cents,date:r.created_at}));
 return db`select p.* from jsonb_to_recordset(${JSON.stringify(minimal)}::jsonb)
 as p(merchant_order_id text,status text,method text,cents integer,date timestamptz)
 left join public.tsun_merchant_order_labels l using(merchant_order_id)
 left join public.tsun_merchant_orders o using(merchant_order_id)
 where coalesce(l.label,'online')='online' and o.merchant_order_id is null`;
}
async function visits(sql,from,paid){
 return sql`with verified as (select distinct visit from tsun_shop_links where token in
 (select jsonb_array_elements_text(${JSON.stringify(paid)}::jsonb)))
 select channel,case when v.visit is not null then 9 else s.step end as stage,count(*)::int as n
 from tsun_shop_visits s left join verified v using(visit)
 where started >= (${from}::date::timestamp at time zone 'Asia/Hong_Kong') group by 1,2`;
}
function aggregate(range,rows,orders){
 const stages=Array(9).fill(0),channels={},methods={},daily={};
 for(const row of rows){
  const ch=channels[row.channel]??={visits:0,paid:0};
  ch.visits+=row.n;if(row.stage===9)ch.paid+=row.n;
  for(let i=0;i<row.stage;i++)stages[i]+=row.n;
 }
 let amount=0,paid=0;
 for(const r of orders){
  const m=methods[r.method]??={total:0,paid:0,amount:0};
  m.total++;
  if(r.status!=='paid')continue;
  const date=new Date(Date.parse(r.date)+28800000).toISOString().slice(0,10);
  daily[date]=(daily[date]||0)+r.cents;
  paid++;amount+=r.cents;m.paid++;m.amount+=r.cents;
 }
 return {...range,stages,channels,methods,daily,paid,amount};
}
async function report(db,records,period){
 const range=bounds(period),orders=await eligible(db,records,range.from);
 const sql=neon(process.env.DATABASE_URL);await init(sql);
 const rows=await visits(sql,range.from,orders.filter(o=>o.status==='paid').map(o=>digest(o.merchant_order_id)));
 return aggregate(range,rows,orders);
}
module.exports={track,report,valid,bounds,init,save,visits,eligible,aggregate};
