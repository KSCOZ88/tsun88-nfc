'use strict';
// PayPal Orders v2. Server-side prices; persistent order/capture state in Neon.
const {ensureProductionQueue,scheduleProductionSync}=require('./production-queue');
const {salesItems}=require('./merchant-sales');
const {createHash,createHmac,timingSafeEqual}=require('node:crypto');
const {neon}=require('@neondatabase/serverless');
const {summary}=require('./airwallex-checkout');
const paymentLocks=require('./payment-attempt-lock');
const fail=(message,status=422)=>Object.assign(new Error(message),{status});
let schemaPromise;
function config(){
  const live=process.env.VERCEL_ENV==='production';
  const id=process.env[live?'PAYPAL_CLIENT_ID':'PAYPAL_SANDBOX_CLIENT_ID'];
  const secret=process.env[live?'PAYPAL_CLIENT_SECRET':'PAYPAL_SANDBOX_CLIENT_SECRET'];
  if(!id||!secret)throw fail(live?'PayPal 正式收款密钥未配置':'PayPal 测试环境密钥未配置',503);
  if(!process.env.DATABASE_URL)throw fail('订单数据库尚未连接',503);
  return {id,secret,live,base:live?'https://api-m.paypal.com':'https://api-m.sandbox.paypal.com'};
}
function db(){return neon(process.env.DATABASE_URL);}
async function schema(sql){
  if(!schemaPromise)schemaPromise=(async()=>{
    await sql.transaction([
      sql`SELECT pg_advisory_xact_lock(8828, 10)`,
      sql`CREATE TABLE IF NOT EXISTS tsun_paypal_orders (
      merchant_order_id TEXT PRIMARY KEY,
      paypal_order_id TEXT UNIQUE,
      email TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      order_digest TEXT NOT NULL,
      order_snapshot JSONB NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'pending',
      capture_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      paid_at TIMESTAMPTZ
    )`,
    sql`CREATE TABLE IF NOT EXISTS tsun_paypal_mail (
      merchant_order_id TEXT NOT NULL REFERENCES tsun_paypal_orders(merchant_order_id),
      stage TEXT NOT NULL,
      customer_sent BOOLEAN NOT NULL DEFAULT false,
      merchant_sent BOOLEAN NOT NULL DEFAULT false,
      processing_until TIMESTAMPTZ,
      PRIMARY KEY(merchant_order_id,stage)
    )`,
    sql`ALTER TABLE tsun_paypal_orders ADD COLUMN IF NOT EXISTS checkout_attempt INTEGER NOT NULL DEFAULT 0`,
    sql`CREATE TABLE IF NOT EXISTS tsun_paypal_attempts (
      merchant_order_id TEXT NOT NULL REFERENCES tsun_paypal_orders(merchant_order_id),
      checkout_attempt INTEGER NOT NULL,
      paypal_order_id TEXT UNIQUE,
      checkout_locale TEXT NOT NULL DEFAULT 'en-HK',
      state TEXT NOT NULL DEFAULT 'creating',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      retired_at TIMESTAMPTZ,
      PRIMARY KEY(merchant_order_id,checkout_attempt)
    )`]);
    await paymentLocks.ensurePaymentLocks(sql);
  })().catch(err=>{schemaPromise=null;console.error('PayPal schema setup failed',err?.code||'unknown');throw fail('订单数据库初始化失败，请联系商户',503);});
  return schemaPromise;
}
function hash(x){return createHash('sha256').update(x).digest('hex');}
function safeOrder(order){
  const data=JSON.parse(JSON.stringify(order));
  // Do not store full base64 pet photos in payment DB; production art is sent separately.
  const strip=(obj,depth=0)=>{
    if(!obj||typeof obj!=='object'||depth>12)return;
    for(const [k,v] of Object.entries(obj)){
      if(typeof v==='string'&&(v.startsWith('data:image/')||v.length>15000))obj[k]='[image stored in browser]';
      else if(v&&typeof v==='object')strip(v,depth+1);
    }
  };
  strip(data);
  if(JSON.stringify(data).length>240000)throw fail('订单资料过大，请精简上传图片后重试',413);
  return data;
}
function siteOrigin(req){
  const origin=String(req.headers.origin||'');
  try{const u=new URL(origin);if(u.protocol==='https:'&&(/^tsun88-nfc-l86b(?:-[a-z0-9-]+)?\.vercel\.app$/.test(u.hostname)||['8tsun8.com','www.8tsun8.com'].includes(u.hostname)))return u.origin;}catch{}
  const host=String(process.env.VERCEL_URL||'');if(/^[-\w.]+\.vercel\.app$/.test(host))return 'https://'+host;
  return 'https://www.8tsun8.com';
}
let authCache={key:'',token:'',expires:0};
async function token(c){
  if(authCache.key===c.id&&authCache.expires>Date.now()+30000)return authCache.token;
  let response;try{response=await fetch(c.base+'/v1/oauth2/token',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(c.id+':'+c.secret).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials',signal:AbortSignal.timeout(12000)});}catch{throw fail('暂时无法连接 PayPal',503);}
  const data=await response.json().catch(()=>({}));
  if(!response.ok||!data.access_token){console.error('PayPal token error',response.status,data.name||'');throw fail('PayPal API 授权失败，请核对正式凭证',503);}
  authCache={key:c.id,token:data.access_token,expires:Date.now()+Math.max(60,Number(data.expires_in)||300)*1000};return authCache.token;
}
async function request(c,path,method='GET',body,requestId){
  const access=await token(c);let response;
  try{response=await fetch(c.base+path,{method,headers:{Authorization:'Bearer '+access,'Content-Type':'application/json','Prefer':'return=representation',...(requestId?{'PayPal-Request-Id':requestId}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});}catch{throw fail('PayPal 连接超时，请查询订单状态，避免重复付款',503);}
  const data=await response.json().catch(()=>({}));
  if(!response.ok){
    console.error('[PayPal API]',{status:response.status,name:String(data.name||'').slice(0,60),issue:String(data.details?.[0]?.issue||'').slice(0,70)});
    const error=fail('PayPal 暂时无法处理订单，请稍后重试',response.status===422?422:502);
    // This one documented funding failure is recoverable. Merely having a 422,
    // or receiving a timeout, does not prove that no payment was captured.
    error.instrumentDeclined=response.status===422&&method==='POST'&&path.endsWith('/capture')&&
      data.name==='UNPROCESSABLE_ENTITY'&&Array.isArray(data.details)&&data.details.length>0&&
      data.details.every(detail=>detail.issue==='INSTRUMENT_DECLINED');
    throw error;
  }
  return data;
}
function safeSummary(order){return summary(order);}
function monetary(cents){return (cents/100).toFixed(2);}
const attemptIdentity=row=>({orderId:row.merchant_order_id,provider:'paypal',attemptId:'paypal:'+row.checkout_attempt});
function paymentToken(c,row){return createHmac('sha256',c.secret).update(['8tsun8-paypal-attempt-v1',row.merchant_order_id,row.paypal_order_id,row.checkout_attempt,row.order_digest].join('|')).digest('hex');}
function sameToken(a,b){return typeof b==='string'&&/^[a-f0-9]{64}$/.test(b)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));}
function authorize(c,row,credentials={}){
  if(sameToken(paymentToken(c,row),credentials.paymentToken))return;
  if(credentials.checkoutToken){require('./checkout-return').verify(String(credentials.checkoutToken),'paypal',row.merchant_order_id);return;}
  if(row.payment_status==='paid'&&verifySigningToken(c,row,credentials.orderToken))return;
  throw fail('请重新打开原订单以核对 PayPal 付款',401);
}
function approvalUrl(data){
  const value=data.links?.find(link=>['payer-action','approve'].includes(link.rel))?.href;
  try{const url=new URL(value);if(url.protocol==='https:'&&(url.hostname==='paypal.com'||url.hostname.endsWith('.paypal.com'))&&!url.username&&!url.password)return url.href;}catch{}
  return null;
}
async function ensureCurrentAttempt(sql,row,requestedLocale){
  const locale=requestedLocale==='zh-HK'?'zh-HK':'en-HK';
  await sql`INSERT INTO tsun_paypal_attempts (merchant_order_id,checkout_attempt,paypal_order_id,checkout_locale,state)
    VALUES (${row.merchant_order_id},${row.checkout_attempt},${row.paypal_order_id||null},${locale},${row.payment_status==='retired'?'retired':row.payment_status==='paid'?'paid':row.paypal_order_id?'active':'creating'})
    ON CONFLICT (merchant_order_id,checkout_attempt) DO NOTHING`;
  const [attempt]=await sql`SELECT * FROM tsun_paypal_attempts
    WHERE merchant_order_id=${row.merchant_order_id} AND checkout_attempt=${row.checkout_attempt}`;
  if(!attempt)throw fail('付款尝试无法恢复，请稍后重试',503);
  return attempt;
}
async function lookup(sql,orderId,paypalOrderId){
  if(!/^[A-Za-z0-9_-]{4,120}$/.test(orderId||'')||!/^[A-Z0-9]{8,40}$/.test(paypalOrderId||''))throw fail('付款编号无效');
  const [order]=await sql`SELECT * FROM tsun_paypal_orders WHERE merchant_order_id=${orderId}`;
  if(!order)throw fail('找不到匹配的付款订单',404);
  await ensureCurrentAttempt(sql,order);
  const [attempt]=await sql`SELECT * FROM tsun_paypal_attempts
    WHERE merchant_order_id=${orderId} AND paypal_order_id=${paypalOrderId}`;
  if(!attempt)throw fail('找不到匹配的付款订单',404);
  return {...order,paypal_order_id:paypalOrderId,checkout_attempt:attempt.checkout_attempt,
    attempt_state:attempt.state,is_current:order.paypal_order_id===paypalOrderId};
}
function retiredResult(row){return {id:row.paypal_order_id,paypalOrderId:row.paypal_order_id,status:'RETIRED',retired:true,paid:false,canRetire:false,canResume:false,canCapture:false,totalCents:row.amount_cents,currency:'HKD'};}
function activeLock(lock,row){return lock?.provider==='paypal'&&lock.attempt_id===attemptIdentity(row).attemptId&&lock.state==='active'&&!lock.capture_started_at;}
function hasPayment(data){return (data.purchase_units||[]).some(unit=>(unit.payments?.captures||[]).length||(unit.payments?.authorizations||[]).length);}
function canRetire(data,lock,row){return ['CREATED','PAYER_ACTION_REQUIRED','VOIDED'].includes(data.status)&&!hasPayment(data)&&activeLock(lock,row);}

async function inspect(c,sql,row){
  if(row.attempt_state==='retired'||!row.is_current)return retiredResult(row);
  await paymentLocks.seedExistingAttempt(sql,row.merchant_order_id);
  // Only pre-capture reads may expire. Once capture_started_at exists, neither
  // time nor an APPROVED response is sufficient evidence to unlock the order.
  await sql`UPDATE tsun_payment_attempt_locks SET state='active',operation_id=NULL,lease_until=NULL,updated_at=now()
    WHERE merchant_order_id=${row.merchant_order_id} AND provider='paypal' AND attempt_id=${attemptIdentity(row).attemptId}
      AND state IN ('checking_capture','retiring') AND lease_until<now() AND capture_started_at IS NULL`;
  const data=await request(c,'/v2/checkout/orders/'+encodeURIComponent(row.paypal_order_id));
  if(data.status==='COMPLETED'){
    try{successfulCapture(data,row);}catch(error){
      if(error.status!==409)throw error;
      return {id:row.paypal_order_id,status:'PROCESSING',providerStatus:data.status,paid:false,canRetire:false,canResume:false,canCapture:false,totalCents:row.amount_cents,currency:'HKD'};
    }
    return markPaid(c,sql,row,data);
  }
  const lock=await paymentLocks.getPaymentAttempt(sql,row.merchant_order_id);
  const available=activeLock(lock,row),url=available?approvalUrl(data):null;
  return {id:row.paypal_order_id,paypalOrderId:row.paypal_order_id,status:available?data.status:'PROCESSING',providerStatus:data.status,
    paid:false,totalCents:row.amount_cents,currency:'HKD',canRetire:canRetire(data,lock,row),
    canResume:Boolean(url&&['CREATED','PAYER_ACTION_REQUIRED','APPROVED'].includes(data.status)),url,
    canCapture:available&&data.status==='APPROVED',paymentToken:paymentToken(c,row),mode:c.live?'live':'sandbox'};
}

async function status(orderId,paypalOrderId,credentials={}){
  const c=config(),sql=db();await schema(sql);
  const row=await lookup(sql,orderId,paypalOrderId);authorize(c,row,credentials);
  return inspect(c,sql,row);
}

async function create(req,order,requestedLocale,{resumeOnly=false,verifyOffer=false}={}){
  const c=config(),sql=db();await schema(sql);const s=safeSummary(order);
  if(verifyOffer&&!resumeOnly)await require('./order-shipping').requireCurrentOffer(order,()=>s.totalCents,()=>sql);
  const snapshot=safeOrder(order);
  let [row]=await sql`SELECT * FROM tsun_paypal_orders WHERE merchant_order_id=${s.orderId}`;
  if(row&&(row.order_digest!==s.binding||Number(row.amount_cents)!==s.totalCents||row.email.toLowerCase()!==s.email.toLowerCase()))throw fail('订单金额或邮箱已经变更，请创建新订单',409);
  if(resumeOnly){
    // Legacy local checkouts can upgrade by presenting the original complete
    // order binding. An ID by itself never mints a checkout credential.
    if(!row?.paypal_order_id)throw fail('找不到原 PayPal 付款订单',404);
    if(order.paypalOrderId&&order.paypalOrderId!==row.paypal_order_id)throw fail('原付款尝试已改变，请重新打开当前订单',409);
    await ensureCurrentAttempt(sql,row,requestedLocale);
    const result=await inspect(c,sql,{...row,is_current:true,attempt_state:row.payment_status==='retired'?'retired':'active'});
    return {...result,paymentToken:paymentToken(c,row)};
  }
  if(row?.payment_status==='paid')throw fail('该订单已经付款，请勿重复支付',409);
  if(row?.paypal_order_id&&row.payment_status!=='retired'){
    await ensureCurrentAttempt(sql,row,requestedLocale);
    return {...await inspect(c,sql,{...row,is_current:true,attempt_state:'active'}),paymentToken:paymentToken(c,row)};
  }
  await paymentLocks.assertPaymentProviderAvailable(sql,{orderId:s.orderId,provider:'paypal'});
  const next=row?row.checkout_attempt+(row.payment_status==='retired'?1:0):1;
  await paymentLocks.claimPaymentAttempt(sql,{orderId:s.orderId,provider:'paypal',attemptId:'paypal:'+next});
  if(!row){
    await sql`INSERT INTO tsun_paypal_orders (merchant_order_id,email,amount_cents,order_digest,order_snapshot,checkout_attempt)
      VALUES (${s.orderId},${s.email},${s.totalCents},${s.binding},${JSON.stringify(snapshot)}::jsonb,${next}) ON CONFLICT(merchant_order_id) DO NOTHING`;
  }else if(row.payment_status==='retired'){
    await sql`UPDATE tsun_paypal_orders SET paypal_order_id=NULL,payment_status='pending',checkout_attempt=checkout_attempt+1
      WHERE merchant_order_id=${s.orderId} AND payment_status='retired' AND checkout_attempt=${row.checkout_attempt}`;
  }
  [row]=await sql`SELECT * FROM tsun_paypal_orders WHERE merchant_order_id=${s.orderId}`;
  if(!row||row.order_digest!==s.binding||Number(row.amount_cents)!==s.totalCents||row.email.toLowerCase()!==s.email.toLowerCase()||row.checkout_attempt!==next)throw fail('付款状态已改变，请重新打开当前订单',409);
  const attempt=await ensureCurrentAttempt(sql,row,requestedLocale);
  if(row.paypal_order_id)return {...await inspect(c,sql,{...row,is_current:true,attempt_state:attempt.state}),paymentToken:paymentToken(c,row)};
  const returns=require('./checkout-return');
  const startedAt=await returns.startAttempt(sql,'paypal',s.orderId,String(next));
  const items=[{name:'8TSUN8 NFC Pet Tag',quantity:String(s.itemCount),unit_amount:{currency_code:'HKD',value:monetary(s.tagCents??29900)}}];
  if(s.decorCount)items.push({name:'8TSUN8 Tag Charms',quantity:String(s.decorCount),unit_amount:{currency_code:'HKD',value:'3.00'}});
  const created=await request(c,'/v2/checkout/orders','POST',{
    intent:'CAPTURE',purchase_units:[{reference_id:'8TSUN8',custom_id:s.orderId,amount:{currency_code:'HKD',value:monetary(s.totalCents),breakdown:{item_total:{currency_code:'HKD',value:monetary(s.totalCents-(s.shippingCents||0))},...(s.shippingCents&&{shipping:{currency_code:'HKD',value:monetary(s.shippingCents)}})}},items,...(s.shippingAddress&&{shipping:s.shippingAddress})}],
    payment_source:{paypal:{experience_context:{brand_name:'8TSUN8',locale:attempt.checkout_locale,user_action:'PAY_NOW',...(s.shippingBinding&&{shipping_preference:'SET_PROVIDED_ADDRESS'}),return_url:returns.forOrder('paypal',order,'success',startedAt),cancel_url:returns.forOrder('paypal',order,'cancelled',startedAt)}}}
  },hash('tsun-create-'+s.orderId+'-'+next).slice(0,36));
  const paymentUrl=approvalUrl(created);
  if(!/^[A-Z0-9]{8,40}$/.test(created.id||'')||!paymentUrl)throw fail('PayPal 未返回有效的付款链接',502);
  const saved=await sql.transaction([
    sql`UPDATE tsun_paypal_orders SET paypal_order_id=${created.id} WHERE merchant_order_id=${s.orderId}
      AND checkout_attempt=${next} AND payment_status='pending' AND (paypal_order_id IS NULL OR paypal_order_id=${created.id}) RETURNING *`,
    sql`UPDATE tsun_paypal_attempts SET paypal_order_id=${created.id},state='active'
      WHERE merchant_order_id=${s.orderId} AND checkout_attempt=${next} AND state IN ('creating','active')
      AND (paypal_order_id IS NULL OR paypal_order_id=${created.id}) RETURNING paypal_order_id`
  ]);
  row=saved[0]?.[0];
  if(!row||!saved[1]?.length)throw fail('订单状态发生变化，请核对后重试',409);
  return {id:created.id,url:paymentUrl,status:created.status||'CREATED',canResume:true,canCapture:false,canRetire:true,
    totalCents:s.totalCents,currency:'HKD',paymentToken:paymentToken(c,row),mode:c.live?'live':'sandbox'};
}
function successfulCapture(data,row){
  const unit=data.purchase_units?.[0];const captures=unit?.payments?.captures||[];
  const capture=captures.find(x=>x.status==='COMPLETED');
  if(data.id!==row.paypal_order_id||data.status!=='COMPLETED'||!capture||!capture.id||unit.custom_id!==row.merchant_order_id||
    capture.amount?.currency_code!=='HKD'||Math.round(Number(capture.amount?.value)*100)!==row.amount_cents||
    unit.amount?.currency_code!=='HKD'||Math.round(Number(unit.amount?.value)*100)!==row.amount_cents)
    throw fail('付款尚未完成或订单金额不一致，请勿重复付款',409);
  return capture;
}
function signingToken(c,row){return createHmac('sha256',c.secret).update([row.merchant_order_id,row.paypal_order_id,row.order_digest,row.capture_id].join('|')).digest('hex');}
function verifySigningToken(c,row,v){return typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)&&timingSafeEqual(Buffer.from(signingToken(c,row),'hex'),Buffer.from(v,'hex'));}
async function markPaid(c,sql,row,data){
  const captureData=successfulCapture(data,row);
  if(!row.is_current||row.attempt_state==='retired')throw fail('旧付款尝试已停用，请联系商户核实',409);
  if(row.capture_id&&row.capture_id!==captureData.id)throw fail('付款记录不一致，请联系商户核实',409);
  await ensureProductionQueue(sql);
  const queries=[
    sql`WITH paid AS (
      UPDATE tsun_paypal_orders SET payment_status='paid',capture_id=${captureData.id},paid_at=COALESCE(paid_at,now())
      WHERE merchant_order_id=${row.merchant_order_id} AND paypal_order_id=${row.paypal_order_id}
        AND checkout_attempt=${row.checkout_attempt} AND payment_status<>'retired'
        AND (capture_id IS NULL OR capture_id=${captureData.id}) RETURNING *
    ), paid_attempt AS (
      INSERT INTO tsun_paypal_attempts (merchant_order_id,checkout_attempt,paypal_order_id,state)
      VALUES ((SELECT merchant_order_id FROM paid),${row.checkout_attempt},${row.paypal_order_id},'paid')
      ON CONFLICT (merchant_order_id,checkout_attempt) DO UPDATE SET state=CASE
        WHEN tsun_paypal_attempts.paypal_order_id=excluded.paypal_order_id AND tsun_paypal_attempts.state<>'retired'
        THEN 'paid' ELSE NULL END
      RETURNING merchant_order_id
    ) SELECT paid.* FROM paid JOIN paid_attempt USING (merchant_order_id)`,
    paymentLocks.paidAttemptQuery(sql,attemptIdentity(row)),
    sql`INSERT INTO tsun_production_outbox (merchant_order_id,payment_provider,sales_items)
      SELECT merchant_order_id,'paypal',${JSON.stringify(salesItems(row.order_snapshot))}::jsonb
      FROM tsun_paypal_orders WHERE merchant_order_id=${row.merchant_order_id} AND paypal_order_id=${row.paypal_order_id}
      AND payment_status='paid' AND ${c.live} ON CONFLICT (merchant_order_id) DO NOTHING`
  ];
  const notificationKey={provider:'paypal',orderId:row.merchant_order_id,stage:'payment_received'};
  if(c.live){
    const notifications=require('./order-notifications');
    await notifications.ensureNotificationSchema(sql);
    queries.push(notifications.notificationInsertQuery(sql,{provider:'paypal',paymentId:row.paypal_order_id,stage:'payment_received',
      order:{...row.order_snapshot,id:row.merchant_order_id,customerEmail:row.email,payMethod:'PayPal',paymentStatus:'paid',paymentTransactionId:captureData.id,paidAmountCents:row.amount_cents}}));
  }
  const results=await sql.transaction(queries);
  row=results[0]?.[0];if(!row)throw fail('付款记录不一致，请联系商户核实',409);
  if(c.live){scheduleProductionSync(sql,row.merchant_order_id);require('./order-notifications').scheduleNotification(notificationKey);}
  return {id:row.paypal_order_id,status:'COMPLETED',paid:true,canRetire:false,canResume:false,canCapture:false,
    orderId:row.merchant_order_id,paypalOrderId:row.paypal_order_id,captureId:captureData.id,
    amountTotal:row.amount_cents,totalCents:row.amount_cents,currency:'HKD',orderToken:signingToken(c,row),mode:c.live?'live':'sandbox'};
}

async function retireDeclinedCapture(c,sql,row,lease){
  // PayPal documents INSTRUMENT_DECLINED as a funding failure that requires a
  // restarted checkout. Still re-read the one purchase unit before retiring:
  // https://developer.paypal.com/api/handle-payment-failures/
  const data=await request(c,'/v2/checkout/orders/'+encodeURIComponent(row.paypal_order_id));
  const units=data.purchase_units;
  if(data.id!==row.paypal_order_id||!Array.isArray(units)||units.length!==1)return null;
  const unit=units[0],captures=unit.payments?.captures||[],authorizations=unit.payments?.authorizations||[];
  if(unit.custom_id!==row.merchant_order_id||unit.amount?.currency_code!=='HKD'||
      Math.round(Number(unit.amount?.value)*100)!==row.amount_cents||authorizations.length||
      !Array.isArray(captures)||!captures.every(capture=>capture.status==='DECLINED')||
      !(['CREATED','APPROVED','PAYER_ACTION_REQUIRED','VOIDED'].includes(data.status)||
        (data.status==='COMPLETED'&&captures.length>0)))return null;
  const retired=await sql`WITH declined_gate AS (
    UPDATE tsun_payment_attempt_locks SET state='retired',operation_id=NULL,lease_until=NULL,updated_at=now()
    WHERE merchant_order_id=${row.merchant_order_id} AND provider='paypal' AND attempt_id=${lease.attemptId}
      AND state='capturing' AND operation_id=${lease.operationId} AND capture_started_at IS NOT NULL
    RETURNING merchant_order_id
  ), retired_attempt AS (
    UPDATE tsun_paypal_attempts SET state='retired',retired_at=now()
    WHERE merchant_order_id IN (SELECT merchant_order_id FROM declined_gate) AND paypal_order_id=${row.paypal_order_id}
    RETURNING merchant_order_id
  )
  UPDATE tsun_paypal_orders SET payment_status='retired'
    WHERE merchant_order_id IN (SELECT merchant_order_id FROM retired_attempt) AND paypal_order_id=${row.paypal_order_id}
    AND payment_status<>'paid' RETURNING merchant_order_id`;
  return retired.length?{...retiredResult(row),reason:'INSTRUMENT_DECLINED'}:null;
}

async function capture(orderId,paypalOrderId,credentials={}){
  const c=config(),sql=db();await schema(sql);
  const row=await lookup(sql,orderId,paypalOrderId);authorize(c,row,credentials);
  if(row.attempt_state==='retired'||!row.is_current)throw fail('此 PayPal 付款尝试已停用，请使用当前付款方式',409);
  await paymentLocks.seedExistingAttempt(sql,orderId);
  if(row.payment_status==='paid')return inspect(c,sql,row);
  const lease=await paymentLocks.beginPaypalOperation(sql,attemptIdentity(row),'checking_capture');
  let started=false;
  try{
    let data=await request(c,'/v2/checkout/orders/'+encodeURIComponent(paypalOrderId));
    if(data.status!=='COMPLETED'){
      if(data.status!=='APPROVED')throw fail('客户尚未完成 PayPal 付款授权',409);
      await paymentLocks.startPaypalCapture(sql,lease);started=true;
      data=await request(c,'/v2/checkout/orders/'+encodeURIComponent(paypalOrderId)+'/capture','POST',{},hash('tsun-capture-'+paypalOrderId).slice(0,36));
    }
    return await markPaid(c,sql,row,data);
  }catch(error){
    if(started){
      if(error.instrumentDeclined){
        const declined=await retireDeclinedCapture(c,sql,row,lease).catch(()=>null);
        if(declined)return declined;
      }
      await paymentLocks.markPaypalUncertain(sql,lease).catch(()=>{});
      if(c.live)scheduleReconciliation(orderId);
    }else await paymentLocks.releasePaypalOperation(sql,lease).catch(()=>{});
    throw error;
  }
}

async function retire(orderId,paypalOrderId,credentials={}){
  const c=config(),sql=db();await schema(sql);
  const row=await lookup(sql,orderId,paypalOrderId);authorize(c,row,credentials);
  if(row.attempt_state==='retired'||!row.is_current)return retiredResult(row);
  await paymentLocks.seedExistingAttempt(sql,orderId);
  const lease=await paymentLocks.beginPaypalOperation(sql,attemptIdentity(row),'retiring');
  try{
    const data=await request(c,'/v2/checkout/orders/'+encodeURIComponent(paypalOrderId));
    if(data.status==='COMPLETED')return await markPaid(c,sql,row,data);
    // APPROVED is intentionally not retired. No universal Orders v2 cancel API
    // exists for this CAPTURE flow, and an uncertain capture must remain blocked.
    if(!['CREATED','PAYER_ACTION_REQUIRED','VOIDED'].includes(data.status)||hasPayment(data))throw fail('原 PayPal 付款已获批准或正在处理，请先核对付款结果',409);
    const retired=await sql`WITH gate AS (
      UPDATE tsun_payment_attempt_locks SET state='retired',operation_id=NULL,lease_until=NULL,updated_at=now()
      WHERE merchant_order_id=${orderId} AND provider='paypal' AND attempt_id=${lease.attemptId}
        AND state='retiring' AND operation_id=${lease.operationId} AND lease_until>now() AND capture_started_at IS NULL
      RETURNING merchant_order_id
    ), retired_attempt AS (
      UPDATE tsun_paypal_attempts SET state='retired',retired_at=now()
      WHERE merchant_order_id IN (SELECT merchant_order_id FROM gate) AND paypal_order_id=${paypalOrderId}
      RETURNING merchant_order_id
    )
    UPDATE tsun_paypal_orders SET payment_status='retired'
      WHERE merchant_order_id IN (SELECT merchant_order_id FROM retired_attempt) AND paypal_order_id=${paypalOrderId}
      AND payment_status<>'paid' RETURNING merchant_order_id`;
    if(!retired.length)throw fail('付款状态已改变，请重新核对',409);
    return retiredResult(row);
  }finally{
    await paymentLocks.releasePaypalOperation(sql,lease).catch(()=>{});
  }
}

async function reconcilePending(limit=5,onlyOrderId=null){
  const c=config(),sql=db();await schema(sql);
  // Scan only captures durably started by this state machine, never historical
  // paid orders or unapproved checkouts. This function never calls /capture.
  const pending=await sql`SELECT o.* FROM tsun_payment_attempt_locks l JOIN tsun_paypal_orders o
    ON o.merchant_order_id=l.merchant_order_id AND l.attempt_id='paypal:'||o.checkout_attempt::text
    WHERE l.provider='paypal' AND l.state IN ('capturing','uncertain') AND l.capture_started_at IS NOT NULL
      AND o.paypal_order_id IS NOT NULL AND o.payment_status<>'retired'
      AND (${onlyOrderId}::text IS NULL OR o.merchant_order_id=${onlyOrderId})
    ORDER BY l.updated_at LIMIT ${Math.min(10,Math.max(1,Number(limit)||5))}`;
  let paid=0,pendingCount=0;
  if(pending.length)await token(c);
  await Promise.all(pending.map(async row=>{
    try{
      const data=await request(c,'/v2/checkout/orders/'+encodeURIComponent(row.paypal_order_id));
      if(data.status==='COMPLETED'){
        await markPaid(c,sql,{...row,is_current:true,attempt_state:'active'},data);paid++;
      }else pendingCount++;
    }catch(error){pendingCount++;console.error('[PayPal reconciliation]',Number(error?.status)||500);}
    await sql`UPDATE tsun_payment_attempt_locks SET updated_at=now()
      WHERE merchant_order_id=${row.merchant_order_id} AND provider='paypal' AND state IN ('capturing','uncertain')`.catch(()=>{});
  }));
  return {checked:pending.length,paid,pending:pendingCount};
}
function scheduleReconciliation(orderId){
  require('@vercel/functions').waitUntil(reconcilePending(1,orderId).catch(error=>console.error('[PayPal reconciliation scheduling]',Number(error?.status)||500)));
}
async function verifiedPaid(orderId,paypalOrderId,signature,order){
  const c=config(),sql=db();await schema(sql);
  const [row]=await sql`SELECT * FROM tsun_paypal_orders WHERE merchant_order_id=${orderId} AND paypal_order_id=${paypalOrderId} AND payment_status='paid'`;
  if(!row||!verifySigningToken(c,row,signature))throw fail('没有有效的 PayPal 已付款记录',401);
  const s=safeSummary(order);
  if(s.binding!==row.order_digest||s.totalCents!==row.amount_cents)throw fail('提交订单与已付款商品不一致',409);
  const current=await request(c,'/v2/checkout/orders/'+encodeURIComponent(paypalOrderId));successfulCapture(current,row);
  return {row,sql,summary:s};
}
function bodyOf(req){const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};if(!body||Array.isArray(body)||typeof body!=='object'||Buffer.byteLength(JSON.stringify(body))>9*1024*1024)throw fail('订单资料无效',413);return body;}
function post(req,res){res.setHeader('Cache-Control','no-store');if(req.method!=='POST'){res.status(405).json({error:'仅支持 POST'});return false;}const origin=String(req.headers?.origin||'');if(origin&&siteOrigin({headers:{origin}})!==origin){res.status(403).json({error:'付款请求来源不正确'});return false;}return true;}
function error(res,err){console.error('[PayPal handler]',err?.status||500,err?.message||'unknown');res.status(err?.status||502).json({error:err?.status<500?err.message:'付款服务暂时无法处理，请稍后重试'});}
module.exports={config,db,schema,create,status,retire,capture,reconcilePending,verifiedPaid,bodyOf,post,error};
