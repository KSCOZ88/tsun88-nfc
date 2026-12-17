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
  await sql`alter table tsun_shop_visits add column if not exists ad_code text, add column if not exists ad_visitor text`;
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
 (b.order===''||(b.stage===8&&typeof b.order==='string'&&/^[0-9a-f]{64}$/.test(b.order)))&&
 Object.keys(b).every(k=>['id','source','stage','order','ad','visitor'].includes(k))&&
 ((!('ad' in b)&&!('visitor' in b))||(b.source==='instagram'&&typeof b.ad==='string'&&
 /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(b.ad)&&typeof b.visitor==='string'&&
 /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(b.visitor)));
}
async function save(sql,b){
 const visit=digest(b.id);
 await sql`insert into tsun_shop_visits(visit,channel,step,ad_code,ad_visitor) values(${visit},${b.source},${b.stage},${b.ad||null},${b.ad?digest(b.ad+":"+b.visitor):null})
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
async function adReport(sql,from,paid){
 // One link per order token. Multiple orders by one shopper count separately.
 return sql`with confirmed as (
  select visit,count(distinct token)::int as orders from tsun_shop_links
  where token in (select jsonb_array_elements_text(${JSON.stringify(paid)}::jsonb)) group by visit
 )
 select ad_code as code,count(distinct ad_visitor)::int as visitors,
 (count(distinct ad_visitor) filter(where step>=2))::int as starts,
 coalesce(sum(c.orders),0)::int as orders
 from tsun_shop_visits s left join confirmed c using(visit)
 where channel='instagram' and ad_code is not null
 and started >= (${from}::date::timestamp at time zone 'Asia/Hong_Kong')
 group by ad_code order by orders desc, visitors desc, ad_code`;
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
 const paid=orders.filter(o=>o.status==='paid').map(o=>digest(o.merchant_order_id));
 const [rows,ads]=await Promise.all([visits(sql,range.from,paid),adReport(sql,range.from,paid)]);
 return {...aggregate(range,rows,orders),ads};
}
module.exports={track,report,valid,bounds,init,save,visits,adReport,eligible,aggregate};
