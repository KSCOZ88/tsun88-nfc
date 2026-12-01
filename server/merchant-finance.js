'use strict';
const {receiptSummary} = require('./merchant-order-labels');
const fail=(code,status=422)=>Object.assign(new Error(code),{code,status});
const methods=new Set(['cash','fps','payme','bank','other']);
const kinds=new Set(['expense','other_income']);
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
function txt(v,max,required=false){if(typeof v!=='string'||v.trim().length>max||(required&&!v.trim()))throw fail('invalid_text');return v.trim();}
function units(v,max=999999999){if(typeof v!=='string'||!/^\\d{1,7}(?:\\.\\d{1,2})?$/.test(v))throw fail('invalid_amount');const [a,b='']=v.split('.');const n=Number(a)*100+Number(b.padEnd(2,'0'));if(n>max)throw fail('invalid_amount');return n;}
function date(v,optional=false){if(optional&&!v)return null;if(typeof v!=='string'||!/^\\d{4}-\\d{2}-\\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw fail('invalid_date');return v;}
function method(v){if(!methods.has(v))throw fail('invalid_method');return v;}
function commission(mode,rate,cents,qty){if(cents<=0||rate==null)return 0;return mode==='percent'?Math.round(cents*rate/10000):mode==='fixed'?qty*rate:0;}
async function overview(sql,payments){
 const [people,orders,entries,settlements,receipts]=await Promise.all([
 sql`select id,name,mode,rate,active from public.tsun_finance_people order by active desc,name,id`,
 sql`select o.merchant_order_id as id,n.order_number,o.order_details->'items'->0->>'petName' as pet_name,
   (o.created_at at time zone 'Asia/Hong_Kong')::date::text as order_date,
   jsonb_array_length(coalesce(o.order_details->'items','[]'::jsonb)) as quantity,
   coalesce(l.label,case when o.merchant_order_id like 'TEST-%' then 'test' else 'offline' end) as label,
   l.offline_status,case when l.label='offline' and l.offline_status='paid' then l.offline_received_cents else 0 end as cents,
   a.person_id,a.mode,a.rate,a.payment_method,a.received_on::text,a.note,coalesce(a.settled_cents,0) as settled_cents,a.settled_at
   from public.tsun_merchant_orders o left join public.tsun_order_numbers n using(merchant_order_id)
   left join public.tsun_merchant_order_labels l using(merchant_order_id)
   left join public.tsun_finance_assignments a using(merchant_order_id)
   where coalesce(l.label,case when o.merchant_order_id like 'TEST-%' then 'test' else 'offline' end)='offline' or a.merchant_order_id is not null
   order by o.created_at desc`,
 sql`select id,kind,category,amount_cents,occurred_on::text,payment_method,note from public.tsun_finance_entries order by occurred_on desc,created_at desc`,
 sql`select id,merchant_order_id,person_id,amount_cents,paid_on::text,note from public.tsun_finance_settlements order by paid_on desc,created_at desc`,
 receiptSummary(sql,payments,null)
 ]);
 return {people,orders:orders.map(o=>({...o,due:commission(o.mode,o.rate,Number(o.cents),o.quantity)})),entries,settlements,receipts};
}
async function mutate(sql,body){
 const {action}=body;
 if(action==='finance-person'){
  const name=txt(body.name,80,true),mode=body.mode;
  if(!['percent','fixed'].includes(mode))throw fail('invalid_rule');
  const rate=units(body.rate,mode==='percent'?10000:99999999);
  if(typeof body.active!=='boolean')throw fail('invalid_active');
  if(body.id){if(!uuid(body.id))throw fail('invalid_id');const [row]=await sql`update public.tsun_finance_people set name=${name},mode=${mode},rate=${rate},active=${body.active} where id=${body.id} returning id`;if(!row)throw fail('person_missing',404);}
  else await sql`insert into public.tsun_finance_people(name,mode,rate,active) values(${name},${mode},${rate},${body.active})`;
  return {saved:true};
 }
 if(action==='finance-assignment'){
  const id=txt(body.id,120,true),person=body.personId||null;
  if(person&&!uuid(person))throw fail('invalid_id');
  const m=method(body.method),d=date(body.receivedOn,true),note=txt(body.note||'',500);
  const [row]=await sql`insert into public.tsun_finance_assignments(merchant_order_id,person_id,mode,rate,payment_method,received_on,note)
   select o.merchant_order_id,p.id,p.mode,p.rate,${m},${d}::date,${note}
   from public.tsun_merchant_orders o
   left join public.tsun_merchant_order_labels l using(merchant_order_id)
   left join public.tsun_finance_people p on p.id=${person}::uuid
   left join public.tsun_finance_assignments old using(merchant_order_id)
   where o.merchant_order_id=${id} and coalesce(l.label,case when o.merchant_order_id like 'TEST-%' then 'test' else 'offline' end)='offline'
     and (${person}::uuid is null or (p.id is not null and (p.active or old.person_id=p.id)))
   on conflict(merchant_order_id) do update set
   person_id=excluded.person_id,mode=case when tsun_finance_assignments.person_id is not distinct from excluded.person_id then tsun_finance_assignments.mode else excluded.mode end,
   rate=case when tsun_finance_assignments.person_id is not distinct from excluded.person_id then tsun_finance_assignments.rate else excluded.rate end,
   payment_method=excluded.payment_method,received_on=excluded.received_on,note=excluded.note,updated_at=now()
   where tsun_finance_assignments.settled_at is null or tsun_finance_assignments.person_id is not distinct from excluded.person_id
   returning merchant_order_id`;
  if(!row)throw fail('assignment_not_available',409);return {saved:true};
 }
 if(action==='finance-entry'){
  if(!uuid(body.id)||!kinds.has(body.kind))throw fail('invalid_entry');
  const amount=units(body.amount);if(!amount)throw fail('invalid_amount');
  const category=txt(body.category,80,true),d=date(body.date),m=method(body.method),note=txt(body.note||'',500);
  await sql`insert into public.tsun_finance_entries(id,kind,category,amount_cents,occurred_on,payment_method,note)
   values(${body.id},${body.kind},${category},${amount},${d},${m},${note}) on conflict(id) do nothing`;
  return {saved:true};
 }
 if(action==='finance-settle'){
  const rows=body.rows;if(!Array.isArray(rows)||!rows.length||rows.length>200||rows.some(r=>typeof r.id!=='string'||r.id.length>120||!Number.isSafeInteger(r.before)||!Number.isSafeInteger(r.due)||r.before<0||r.due<0||r.before===r.due)||new Set(rows.map(r=>r.id)).size!==rows.length)throw fail('invalid_settlement');
  const d=date(body.date),note=txt(body.note||'',500);
  if(rows.some(r=>r.due<r.before)&&!note)throw fail('refund_note_required');
  const result=await sql`with requested as (select * from jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) as x(id text,before bigint,due bigint)),
   calculated as (
    select a.merchant_order_id,a.person_id,r.before,r.due,
    case when l.label='offline' and l.offline_status='paid' then
      case when a.mode='percent' then round(l.offline_received_cents::numeric*a.rate/10000)::bigint
       when a.mode='fixed' then jsonb_array_length(o.order_details->'items')::bigint*a.rate else 0 end
      else 0 end as actual
    from requested r join public.tsun_finance_assignments a on a.merchant_order_id=r.id
    join public.tsun_merchant_orders o using(merchant_order_id)
    left join public.tsun_merchant_order_labels l using(merchant_order_id)
    where a.person_id is not null
   ), changed as (
    update public.tsun_finance_assignments a set settled_cents=c.due,settled_at=now(),updated_at=now()
    from calculated c where a.merchant_order_id=c.merchant_order_id and a.person_id=c.person_id and a.settled_cents=c.before and c.due=c.actual and c.due<>c.before
    returning a.merchant_order_id,a.person_id,c.due-c.before as delta
   ) insert into public.tsun_finance_settlements(merchant_order_id,person_id,amount_cents,paid_on,note)
   select merchant_order_id,person_id,delta,${d},${note} from changed returning merchant_order_id`;
  return {saved:result.length,requested:rows.length};
 }
 throw fail('invalid_finance_action');
}
module.exports={overview,mutate,commission,units,date};
