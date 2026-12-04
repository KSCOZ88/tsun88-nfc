'use strict';

// One durable owner per merchant order. A network timeout never releases a
// capture: only a verified payment result can resolve that uncertainty.
const {randomUUID}=require('node:crypto');
const providers=new Set(['paypal','stripe','airwallex']);
const fail=(message='请先核对原付款状态，避免重复付款',code='payment_attempt_busy')=>Object.assign(new Error(message),{status:409,code});
let schemaPromise;

async function ensurePaymentLocks(sql){
  schemaPromise ||= sql.transaction([
    sql`SELECT pg_advisory_xact_lock(8828, 9)`,
    sql`CREATE TABLE IF NOT EXISTS tsun_payment_attempt_locks (
    merchant_order_id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    attempt_id TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'active',
    operation_id TEXT,
    lease_until TIMESTAMPTZ,
    capture_started_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`]).catch(error=>{schemaPromise=null;throw error;});
  await schemaPromise;
}

function checkIdentity({orderId,provider,attemptId}){
  if(!/^[-\w]{4,120}$/.test(orderId||'')||!providers.has(provider)||
      typeof attemptId!=='string'||!/^[-\w:]{1,150}$/.test(attemptId)){
    throw Object.assign(new Error('付款尝试编号无效'),{status:422});
  }
}

async function getPaymentAttempt(sql,orderId){
  await ensurePaymentLocks(sql);
  const [row]=await sql`SELECT * FROM tsun_payment_attempt_locks WHERE merchant_order_id=${orderId}`;
  return row||null;
}

// Adopt provider records created before this lock was introduced. This is done
// before creating a new provider object, so old PayPal orders cannot be bypassed
// simply by removing their IDs from localStorage. Only fixed table names enter SQL.
async function seedExistingAttempt(sql,orderId){
  if(await getPaymentAttempt(sql,orderId))return;
  const [tables]=await sql`SELECT to_regclass('public.tsun_paypal_orders') AS paypal,
    to_regclass('public.tsun_stripe_orders') AS stripe,
    to_regclass('public.tsun_airwallex_orders') AS airwallex`;
  const candidates=[];
  for(const [provider,table,idField,attemptField,initial] of [
    ['paypal','tsun_paypal_orders','paypal_order_id','checkout_attempt',0],
    ['stripe','tsun_stripe_orders','stripe_session_id','checkout_attempt',1],
    ['airwallex','tsun_airwallex_orders','payment_link_id','fps_attempt',0]
  ]){
    if(!tables?.[provider])continue;
    const [saved]=await sql.query('SELECT to_jsonb(o) AS data FROM '+table+' o WHERE merchant_order_id=$1',[orderId]);
    const row=saved?.data;
    if(!row)continue;
    const state=provider==='paypal'?row.payment_status:row.status;
    if(state==='paid'||(row[idField]&&!['cancelled','retired','failed'].includes(state))){
      candidates.push({provider,attemptId:provider+':'+(row[attemptField]??initial),state:state==='paid'?'paid':'active'});
    }
  }
  const paid=candidates.find(candidate=>candidate.state==='paid');
  const previous=paid||(candidates.length>1?{provider:'conflict',attemptId:'legacy-conflict',state:'uncertain'}:candidates[0]);
  if(previous)await sql`INSERT INTO tsun_payment_attempt_locks (merchant_order_id,provider,attempt_id,state)
    VALUES (${orderId},${previous.provider},${previous.attemptId},${previous.state})
    ON CONFLICT (merchant_order_id) DO NOTHING`;
}

async function claimPaymentAttempt(sql,identity){
  checkIdentity(identity);
  const {orderId,provider,attemptId,replaceOwnActive=false}=identity;
  await ensurePaymentLocks(sql);
  await seedExistingAttempt(sql,orderId);
  const [row]=await sql`INSERT INTO tsun_payment_attempt_locks (merchant_order_id,provider,attempt_id)
    VALUES (${orderId},${provider},${attemptId})
    ON CONFLICT (merchant_order_id) DO UPDATE SET
      provider=excluded.provider,attempt_id=excluded.attempt_id,state='active',
      operation_id=NULL,lease_until=NULL,capture_started_at=NULL,updated_at=now()
    WHERE tsun_payment_attempt_locks.state='retired' OR (
      tsun_payment_attempt_locks.state='active' AND tsun_payment_attempt_locks.capture_started_at IS NULL
      AND tsun_payment_attempt_locks.provider=excluded.provider
      AND (tsun_payment_attempt_locks.attempt_id=excluded.attempt_id OR ${Boolean(replaceOwnActive&&provider!=='paypal')}))
    RETURNING *`;
  if(!row)throw fail();
  return row;
}

async function assertPaymentProviderAvailable(sql,{orderId,provider}){
  checkIdentity({orderId,provider,attemptId:'preflight'});
  await seedExistingAttempt(sql,orderId);
  const row=await getPaymentAttempt(sql,orderId);
  if(row&&row.state!=='retired'&&!(row.provider===provider&&row.state==='active'&&!row.capture_started_at))throw fail();
  return {available:true};
}

// Call only AFTER the named Stripe/Airwallex attempt is confirmed expired or
// inactive at its provider. The exact attempt prevents an old cancel callback
// from unlocking a newer session. PayPal has its own gated retirement below.
async function releasePaymentAttempt(sql,identity){
  checkIdentity(identity);
  if(identity.provider==='paypal')throw fail('PayPal 必须先由服务器核实并停用','paypal_retirement_required');
  await ensurePaymentLocks(sql);
  const {orderId,provider,attemptId}=identity;
  const rows=await sql`UPDATE tsun_payment_attempt_locks SET state='retired',operation_id=NULL,
    lease_until=NULL,updated_at=now()
    WHERE merchant_order_id=${orderId} AND provider=${provider} AND attempt_id=${attemptId}
      AND state='active' AND capture_started_at IS NULL RETURNING merchant_order_id`;
  return {released:rows.length>0};
}

async function beginPaypalOperation(sql,identity,kind){
  checkIdentity(identity);
  if(identity.provider!=='paypal'||!['checking_capture','retiring'].includes(kind))throw fail();
  await ensurePaymentLocks(sql);
  const operationId=randomUUID();
  const {orderId,attemptId}=identity;
  const [row]=await sql`UPDATE tsun_payment_attempt_locks SET state=${kind},operation_id=${operationId},
    lease_until=now()+interval '60 seconds',updated_at=now()
    WHERE merchant_order_id=${orderId} AND provider='paypal' AND attempt_id=${attemptId}
      AND capture_started_at IS NULL
      AND (state='active' OR (state IN ('checking_capture','retiring') AND lease_until<now()))
    RETURNING *`;
  if(!row)throw fail();
  return {orderId,provider:'paypal',attemptId,operationId,state:kind};
}

async function startPaypalCapture(sql,lease){
  const rows=await sql`UPDATE tsun_payment_attempt_locks SET state='capturing',capture_started_at=now(),
    lease_until=NULL,updated_at=now()
    WHERE merchant_order_id=${lease.orderId} AND provider='paypal' AND attempt_id=${lease.attemptId}
      AND state='checking_capture' AND operation_id=${lease.operationId} AND lease_until>now()
      AND capture_started_at IS NULL RETURNING merchant_order_id`;
  if(!rows.length)throw fail();
}

async function releasePaypalOperation(sql,lease){
  await sql`UPDATE tsun_payment_attempt_locks SET state='active',operation_id=NULL,lease_until=NULL,updated_at=now()
    WHERE merchant_order_id=${lease.orderId} AND provider='paypal' AND attempt_id=${lease.attemptId}
      AND state IN ('checking_capture','retiring') AND operation_id=${lease.operationId}
      AND capture_started_at IS NULL`;
}

async function markPaypalUncertain(sql,lease){
  await sql`UPDATE tsun_payment_attempt_locks SET state='uncertain',lease_until=NULL,updated_at=now()
    WHERE merchant_order_id=${lease.orderId} AND provider='paypal' AND attempt_id=${lease.attemptId}
      AND state='capturing' AND operation_id=${lease.operationId}`;
}

function paidAttemptQuery(sql,{orderId,provider,attemptId}){
  checkIdentity({orderId,provider,attemptId});
  // A verified charge takes precedence over any local pending state. Never open
  // another checkout merely because a capture response or DB write was delayed.
  return sql`INSERT INTO tsun_payment_attempt_locks (merchant_order_id,provider,attempt_id,state)
    VALUES (${orderId},${provider},${attemptId},'paid')
    ON CONFLICT (merchant_order_id) DO UPDATE SET state='paid',operation_id=NULL,lease_until=NULL,updated_at=now()
    RETURNING merchant_order_id`;
}

module.exports={ensurePaymentLocks,getPaymentAttempt,seedExistingAttempt,assertPaymentProviderAvailable,claimPaymentAttempt,releasePaymentAttempt,
  beginPaypalOperation,startPaypalCapture,releasePaypalOperation,markPaypalUncertain,paidAttemptQuery};
