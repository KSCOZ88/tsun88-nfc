'use strict';

const {neon} = require('@neondatabase/serverless');

const {onlineStart} = require('./merchant-sales');
const labels = new Set(['test', 'offline', 'online']);
const offlineStatuses = new Set(['not_made', 'made_unpaid', 'paid']);
const historyStatuses = new Set([...offlineStatuses, 'pending', 'unmarked']);

function failure(status, code) {
  return Object.assign(new Error(code), {status, code});
}

async function onlinePayments(id = '', databaseUrl = process.env.DATABASE_URL) {
  if (!databaseUrl) throw failure(503, 'payment_records_unavailable');
  const sql = neon(databaseUrl);
  // A provider table is first created by its checkout flow.
  const existing = query => query.catch(error => {
    if (error.code === '42P01') return [];
    throw error;
  });
  const batches = await Promise.all([
    existing(sql`select merchant_order_id, 'stripe' as provider, coalesce(to_jsonb(tsun_stripe_orders)->>'payment_method','stripe') as method, status, amount_cents, created_at,
      order_snapshot->'items'->0->>'petName' as pet_name
      from tsun_stripe_orders where status in ('paid', 'pending') and (${id} = '' or merchant_order_id = ${id})`),
    existing(sql`select merchant_order_id, 'airwallex' as provider, coalesce(to_jsonb(tsun_airwallex_orders)->>'payment_kind','airwallex') as method, status, amount_cents, created_at,
      order_snapshot->'items'->0->>'petName' as pet_name
      from tsun_airwallex_orders where status in ('paid', 'pending') and (${id} = '' or merchant_order_id = ${id})`),
    existing(sql`select merchant_order_id, 'paypal' as provider, payment_status as status, amount_cents, created_at,
      order_snapshot->'items'->0->>'petName' as pet_name
      from tsun_paypal_orders where paypal_order_id is not null and payment_status in ('paid', 'pending')
      and (${id} = '' or merchant_order_id = ${id})`)
  ]);
  return preferredPayments(batches.flat());
}

function preferredPayments(payments) {
  // A customer may try different providers for the same checkout. A verified
  // payment takes precedence over outstanding attempts.
  const sorted = payments.slice().sort((left, right) =>
    Number(right.status === 'paid') - Number(left.status === 'paid') ||
    new Date(right.created_at).getTime() - new Date(left.created_at).getTime() ||
    left.provider.localeCompare(right.provider));
  const byId = new Map();
  for (const row of sorted) {
    if (!byId.has(row.merchant_order_id)) byId.set(row.merchant_order_id, row);
  }
  return [...byId.values()];
}

function labelValues(input) {
  const {label, offlineStatus, offlineAmount} = input;
  if (!labels.has(label)) throw failure(422, 'invalid_order_label');
  if (label !== 'offline') return [label, null, null];
  if (offlineStatus === 'unmarked') return [label, null, null];
  if (!offlineStatuses.has(offlineStatus)) throw failure(422, 'invalid_offline_status');
  if (offlineStatus !== 'paid') return [label, offlineStatus, null];
  if (typeof offlineAmount !== 'string' || !/^(?:0|[1-9][0-9]{0,6})(?:\.[0-9]{1,2})?$/.test(offlineAmount)) {
    throw failure(422, 'invalid_offline_amount');
  }
  const [dollars, cents = ''] = offlineAmount.split('.');
  const amount = Number(dollars) * 100 + Number(cents.padEnd(2, '0'));
  if (amount < 1) throw failure(422, 'invalid_offline_amount');
  return [label, offlineStatus, amount];
}

async function saveOrderLabel(sql, id, input) {
  const [label, status, cents] = labelValues(input);
  const [row] = await sql`insert into public.tsun_merchant_order_labels
    (merchant_order_id, label, offline_status, offline_received_cents)
    values (${id}, ${label}, ${status}, ${cents})
    on conflict (merchant_order_id) do update set label = excluded.label,
      offline_status = excluded.offline_status, offline_received_cents = excluded.offline_received_cents,
      updated_at = now()
    returning label as accounting_label, offline_status, offline_received_cents`;
  return row;
}

async function receiptSummary(sql, payments, days) {
  const [totals] = await sql`with payments as (
    select * from jsonb_to_recordset(${JSON.stringify(payments)}::jsonb) as p(
      merchant_order_id text, provider text, status text, amount_cents integer, created_at timestamptz)
  ), available as (
    select merchant_order_id, provider as payment_provider, created_at, status, amount_cents, 1 as priority from payments
    union all
    select merchant_order_id, 'merchant', created_at, null, null, 2 from public.tsun_merchant_orders
    union all
    select merchant_order_id, payment_provider, created_at, 'paid', null, 3 from public.tsun_order_reviews
    union all
    select merchant_order_id, payment_provider, created_at, 'paid', null, 4 from public.tsun_production_jobs
      where payment_provider in ('stripe', 'paypal', 'airwallex')
  ), entries as (
    select distinct on (merchant_order_id) merchant_order_id, payment_provider, created_at, status, amount_cents
    from available
    order by merchant_order_id, (status = 'paid') desc nulls last, priority
  ), ledger as (
    select coalesce(l.label, case when e.merchant_order_id like 'TEST-%' then 'test'
      when o.merchant_order_id is not null then 'offline' else 'online' end) as label,
      e.status, e.amount_cents, l.offline_status, l.offline_received_cents
    from entries e left join public.tsun_merchant_order_labels l using (merchant_order_id)
    left join public.tsun_merchant_orders o using (merchant_order_id)
    where (e.created_at >= ${onlineStart}::timestamptz or l.label = 'offline' or o.merchant_order_id is not null)
      and (${days}::integer is null or e.created_at >=
      ((now() at time zone 'Asia/Hong_Kong')::date - (${days}::integer - 1))::timestamp at time zone 'Asia/Hong_Kong')
  )
  select coalesce(sum(amount_cents) filter (where label = 'online' and status = 'paid'), 0) as online_received_cents,
    coalesce(sum(offline_received_cents) filter (where label = 'offline' and offline_status = 'paid'), 0) as offline_received_cents,
    coalesce(sum(amount_cents) filter (where label = 'online' and status = 'pending'), 0) as online_pending_cents,
    count(*) filter (where label = 'online' and status = 'paid' and amount_cents is null)::integer as paid_without_amount,
    count(*) filter (where label = 'offline' and offline_status is null)::integer as offline_without_status
  from ledger`;
  return totals;
}

module.exports = {labels, historyStatuses, onlinePayments, preferredPayments, receiptSummary, saveOrderLabel};
