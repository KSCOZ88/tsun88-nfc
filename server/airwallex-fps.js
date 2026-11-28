'use strict';

const {createHash}=require('node:crypto');
const {auth,configuration,summary,retireSession}=require('./airwallex-checkout');
const {begin,complete,db,fpsSchema}=require('./airwallex-order-store');

const qrMethods=Object.freeze({
 fps:{flow:'webqr',minutes:10},
 alipaycn:{flow:'qrcode',minutes:10,mobileMinutes:10},
 alipayhk:{flow:'qrcode',minutes:10,mobileMinutes:10},
 wechatpay:{flow:'qrcode',minutes:120,mobileMinutes:5}
});
const supportsQr=type=>typeof type==='string'&&Object.hasOwn(qrMethods,type);
const idPattern=/^[A-Za-z0-9_-]{6,120}$/;
const fail=(message,status=409)=>Object.assign(new Error(message),{status});
const requestId=(action,parts)=>'fps-'+action+'-'+createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0,42);

async function request(config,path,body){
 const token=await auth(config);
 const response=await fetch(config.base+'/api/v1/pa/payment_intents/'+path,{
  headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','x-api-version':'2025-02-14'},
  ...(body?{method:'POST',body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(13000)
 }).catch(()=>{throw fail('Airwallex QR payment is temporarily unavailable.',503);});
 if(!response.ok){
  const error=await response.json().catch(()=>({}));
  const code=String(error.code||'');
  console.warn('[Airwallex QR]',{status:response.status,code:/^[a-z0-9_]{1,64}$/i.test(code)?code:'unknown',method:body?.payment_method?.type||'lookup',flow:body?.payment_method?.[body?.payment_method?.type]?.flow||''});
  throw Object.assign(fail('Airwallex could not prepare or verify the payment.',response.status===409?409:503),
   {upstreamStatus:response.status});
 }
 return response.json();
}

function confirmBinding(intent,id,s,type){
 if(intent.id!==id||intent.currency!=='HKD'||Math.round(Number(intent.amount)*100)!==s.totalCents||
    intent.merchant_order_id!==s.orderId||intent.metadata?.order_binding!==s.binding||
    intent.metadata?.checkout_method!=='8tsun8_'+type){
  throw fail('QR payment does not match this order.');
 }
}

function lookup(config,id){
 if(typeof id!=='string'||!idPattern.test(id))throw fail('Invalid QR payment ID.',422);
 return request(config,encodeURIComponent(id));
}

async function verify(id,order,type='fps'){
 const config=configuration(),s=summary(order);
 const intent=await lookup(config,id);
 confirmBinding(intent,id,s,type);
 if(intent.status!=='SUCCEEDED')throw fail('QR payment is not confirmed.');
 const attempt=intent.latest_payment_attempt;
 if(attempt?.payment_method?.type!==type||
    Math.round(Number(attempt.captured_amount??intent.captured_amount)*100)!==s.totalCents){
  throw fail('Payment method or captured amount does not match this order.');
 }
 return {paid:true,paymentIntentId:id,amountCents:s.totalCents,currency:'HKD',mode:config.mode};
}

function mobilePaymentMethod(type,os){
 if(!qrMethods[type]?.mobileMinutes||!['android','ios'].includes(os))return null;
 return {flow:'mobile_web',...(type==='wechatpay'?{}:{os_type:os})};
}

function paymentAction(config,type,confirmation,now){
 const action=confirmation.next_action;
 const time=Date.parse(confirmation.latest_payment_attempt?.created_at||confirmation.updated_at||'');
 const started=Number.isFinite(time)?Math.min(time,now):now;
 if(action?.type==='render_qrcode'&&typeof action.qrcode==='string'&&action.qrcode&&action.qrcode.length<=2048){
  return {text:action.qrcode,expiresAt:started+qrMethods[type].minutes*60000};
 }
 if(qrMethods[type]?.mobileMinutes&&action?.type==='redirect'&&action.method==='GET'&&typeof action.url==='string'&&action.url.length<=4096){
  try{
   const url=new URL(action.url);
   const onProvider=url.origin===new URL(config.base).origin&&url.pathname.startsWith('/pa/redirect/');
   const onWechat=type==='wechatpay'&&url.origin==='https://wx.tenpay.com';
   if((onProvider||onWechat)&&!url.username&&!url.password){
    return {redirectUrl:url.href,expiresAt:started+qrMethods[type].mobileMinutes*60000};
   }
  }catch{}
 }
 throw fail('Airwallex did not return a valid payment action.',502);
}

async function confirmPayment(config,id,s,type,previous,mobileOs){
 const keyParts=[id,previous?.expiresAt||0];
 const endpoint=encodeURIComponent(id)+'/confirm';
 const qr={flow:qrMethods[type].flow};
 const mobile=mobilePaymentMethod(type,mobileOs);
 const confirm=(details,key)=>request(config,endpoint,{
  request_id:requestId('confirm',key),payment_method:{type,[type]:details}
 });
 if(!mobile)return confirm(qr,keyParts);
 try{
  return await confirm(mobile,keyParts);
 }catch(error){
  // A timeout or conflict may have created a payable session. Only use the
  // QR fallback after an explicit provider rejection and a status check.
  if(![400,403,422].includes(error.upstreamStatus))throw error;
  const current=await lookup(config,id);
  confirmBinding(current,id,s,type);
  if(current.status==='SUCCEEDED')return current;
  const flow=current.latest_payment_attempt?.payment_method?.[type]?.flow;
  const resumingQr=current.status==='REQUIRES_CUSTOMER_ACTION'&&flow===qr.flow;
  if(current.status!=='REQUIRES_PAYMENT_METHOD'&&!resumingQr)throw error;
  return confirm(qr,[...keyParts,'qr-fallback']);
 }
}

async function prepare(order,type='fps',mobileOs){
 if(!supportsQr(type))throw fail('Unsupported QR payment method.',422);
 const config=configuration();
 if(summary(order).orderId.length>64)throw fail('Invalid order number.',422);
 const lease=await begin(order,type);
 const {s,sql,existing,attempt}=lease;
 const identity=[config.mode,s.orderId,s.binding];
 if(attempt)identity.push(attempt);
 if(type!=='fps')identity.push(type);
 let id=existing?.payment_link_id;
 let intent;
 if(id){
  intent=await lookup(config,id);
 }else{
  intent=await request(config,'create',{
   request_id:requestId('create',identity),
   amount:s.totalCents/100,currency:'HKD',merchant_order_id:s.orderId,
   ...(type==='fps'?{}:{return_url:require('./checkout-return').forOrder('airwallex',order)}),
   metadata:{order_binding:s.binding,checkout_method:'8tsun8_'+type}
  });
  id=intent.id;
  if(typeof id!=='string'||!idPattern.test(id))throw fail('Airwallex returned an invalid QR payment.',502);
  confirmBinding(intent,id,s,type);
  await complete(lease,{paymentLinkId:id,url:null});
 }
 confirmBinding(intent,id,s,type);
 if(intent.status==='SUCCEEDED')return {id,paid:true,totalCents:s.totalCents};
 const previous=existing?.fps_qr;
 const now=Date.now();
 if(previous?.expiresAt>now){
  return intent.status==='REQUIRES_CUSTOMER_ACTION'
   ? {id,totalCents:s.totalCents,...previous}
   : {id,totalCents:s.totalCents,pending:true};
 }
 if(!['REQUIRES_PAYMENT_METHOD','REQUIRES_CUSTOMER_ACTION'].includes(intent.status)){
  return {id,totalCents:s.totalCents,pending:true};
 }
 const confirmation=await confirmPayment(config,id,s,type,previous,mobileOs);
 if(confirmation.status==='SUCCEEDED'){
  confirmBinding(confirmation,id,s,type);
  return {id,paid:true,totalCents:s.totalCents};
 }
 const payment=paymentAction(config,type,confirmation,now);
 const [stored]=await sql`UPDATE tsun_airwallex_orders SET fps_qr=${JSON.stringify(payment)}::jsonb
  WHERE merchant_order_id=${s.orderId} AND payment_link_id=${id} AND payment_kind=${type} AND status='pending'
  AND (fps_qr IS NULL OR (fps_qr->>'expiresAt')::bigint<=${now})
  RETURNING fps_qr`;
 if(stored)return {id,totalCents:s.totalCents,...stored.fps_qr};
 const [latest]=await sql`SELECT status,fps_qr FROM tsun_airwallex_orders
  WHERE merchant_order_id=${s.orderId} AND payment_link_id=${id}`;
 return latest?.status==='pending'&&latest.fps_qr?.expiresAt>now
  ? {id,totalCents:s.totalCents,...latest.fps_qr}
  : {id,totalCents:s.totalCents,pending:true};
}

async function cancel(order,type='fps'){
 const legacyLink=type==='payment_link';
 if(!legacyLink&&type!=='unionpay'&&!supportsQr(type))throw fail('Unsupported payment method.',422);
 if(legacyLink&&!order?.airwallexSessionId)throw fail('Missing the active payment link.',422);
 const s=summary(order), sql=db();
 await fpsSchema(sql);
 const attempt=order.airwallexFpsAttempt??0;
 if(!Number.isInteger(attempt)||attempt<0)throw fail('Invalid QR checkout.',422);
 // Fence a start request that has been sent but has not written its first row.
 if(!legacyLink)await sql`INSERT INTO tsun_airwallex_orders
  (merchant_order_id,email,amount_cents,order_binding,order_snapshot,payment_kind,status,fps_attempt)
  SELECT ${s.orderId},${s.email},${s.totalCents},${s.binding},'{}'::jsonb,${type},'cancelled',1
  WHERE ${attempt}=0 AND ${order.airwallexSessionId??null}::text IS NULL
  ON CONFLICT DO NOTHING`;
 const [row]=await sql`SELECT order_binding,status,payment_kind,payment_link_id,fps_attempt
  FROM tsun_airwallex_orders WHERE merchant_order_id=${s.orderId}`;
 if(!row||row.order_binding!==s.binding||row.payment_kind!==type||
    (order.airwallexSessionId&&order.airwallexSessionId!==row.payment_link_id)){
  throw fail('Airwallex checkout does not match this order.');
 }
 if(row.status==='cancelled'&&row.fps_attempt===attempt+1)return {cancelled:true,attempt:row.fps_attempt};
 if(row.fps_attempt!==attempt)throw fail('This checkout has changed. Reopen the current order.');
 const id=row.payment_link_id;
 if(row.status==='paid')return {paid:true,id};
 if(legacyLink){
  const outcome=await require('./airwallex-payment-links').retire(id,s);
  if(outcome)return outcome;
 }else if(id&&type==='unionpay'){
  const outcome=await retireSession(id,s);
  if(outcome)return outcome;
 }else if(id){
  const config=configuration();
  let intent=await lookup(config,id);
  confirmBinding(intent,id,s,type);
  if(intent.status==='SUCCEEDED')return {paid:true,id};
  if(['REQUIRES_PAYMENT_METHOD','REQUIRES_CUSTOMER_ACTION','REQUIRES_CAPTURE'].includes(intent.status)){
   try{
    intent=await request(config,encodeURIComponent(id)+'/cancel',{request_id:requestId('cancel',[id])});
   }catch(error){
    // The bank can finish the transfer while the cancellation is in flight.
    intent=await lookup(config,id);
    if(!['SUCCEEDED','CANCELLED'].includes(intent.status))throw error;
   }
   confirmBinding(intent,id,s,type);
  }
  if(intent.status==='SUCCEEDED')return {paid:true,id};
  if(intent.status!=='CANCELLED')return {pending:true,id};
 }
 const [cancelled]=await sql`UPDATE tsun_airwallex_orders SET status='cancelled',fps_qr=NULL,fps_attempt=fps_attempt+1
  WHERE merchant_order_id=${s.orderId} AND fps_attempt=${attempt} AND payment_kind=${type}
  AND status IN ('creating','pending') AND payment_link_id IS NOT DISTINCT FROM ${id}
  RETURNING fps_attempt`;
 if(cancelled)return {cancelled:true,attempt:cancelled.fps_attempt};
 const [latest]=await sql`SELECT status,fps_attempt,payment_link_id FROM tsun_airwallex_orders
  WHERE merchant_order_id=${s.orderId}`;
 if(latest?.status==='cancelled'&&latest.fps_attempt===attempt+1)return {cancelled:true,attempt:latest.fps_attempt};
 if(latest?.status==='paid'&&latest.payment_link_id===id)return {paid:true,id};
 return {pending:true};
}

module.exports={prepare,verify,cancel,supportsQr};
