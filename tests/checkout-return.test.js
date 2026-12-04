'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {issue,verify,url,forOrder,startAttempt,restore,recover}=require('../server/checkout-return');
process.env.VERCEL_ENV='production';
process.env.AIRWALLEX_API_KEY='synthetic-airwallex-secret';
process.env.STRIPE_SECRET_KEY='synthetic-stripe-secret';
process.env.PAYPAL_CLIENT_SECRET='synthetic-paypal-secret';
const now=1795877400000,id='TS-TEST-RETURN';
function attemptDatabase(clock){
 const rows=new Map();
 const sql=async (strings,...values)=>{
  const query=strings.join('');
  if(query.includes('pg_advisory_xact_lock'))return [];
  if(query.includes('CREATE TABLE IF NOT EXISTS tsun_checkout_return_attempts'))return [];
  assert.match(query,/INSERT INTO tsun_checkout_return_attempts/);
  assert.match(query,/SET started_at=tsun_checkout_return_attempts.started_at/);
  // Only the provider, order and attempt key enter the query. The database
  // supplies the first timestamp, which a retry must never update.
  assert.equal(values.length,3);
  const key=JSON.stringify(values);
  if(!rows.has(key))rows.set(key,new Date(clock()).toISOString());
  return [{started_at:rows.get(key)}];
 };
 sql.transaction=async queries=>Promise.all(queries);
 return sql;
}
test('old and future browser order dates use the server attempt, stable across midnight',async t=>{
 let clock=Date.parse('2026-12-04T23:59:00Z');
 t.mock.method(Date,'now',()=>clock);
 const sql=attemptDatabase(()=>clock);
 const order={id,createdAt:'2020-01-01T00:00:00Z'};
 const startedAt=await startAttempt(sql,'airwallex',id,'live:unionpay:0');
 const target=new URL(forOrder('airwallex',order,'success',startedAt));
 assert.equal(verify(target.searchParams.get('checkout_token'),'airwallex',id).expires,startedAt+48*3600000);
 clock+=2*60000;
 order.createdAt='2099-01-01T00:00:00Z';
 assert.equal(await startAttempt(sql,'airwallex',id,'live:unionpay:0'),startedAt);
 assert.equal(forOrder('airwallex',order,'success',startedAt),target.href);
 assert.equal(verify(target.searchParams.get('checkout_token'),'airwallex',id).orderId,id);
});
test('an expired attempt cannot silently renew its return capability',async t=>{
 let clock=now;
 t.mock.method(Date,'now',()=>clock);
 const sql=attemptDatabase(()=>clock);
 const startedAt=await startAttempt(sql,'stripe',id,'checkout:1');
 const token=new URL(forOrder('stripe',{id},'success',startedAt)).searchParams.get('checkout_token');
 clock+=48*3600000;
 await assert.rejects(startAttempt(sql,'stripe',id,'checkout:1'),{status:409,code:'CHECKOUT_ATTEMPT_EXPIRED'});
 assert.throws(()=>forOrder('stripe',{id},'success',startedAt),{status:409,code:'CHECKOUT_ATTEMPT_EXPIRED'});
 assert.throws(()=>verify(token,'stripe',id),{status:401});
 const next=await startAttempt(sql,'stripe',id,'checkout:2');
 assert.equal(next,clock);
 assert.notEqual(next,startedAt);
});
test('return URLs require a valid server timestamp and never fall back to browser dates',async t=>{
 t.mock.method(Date,'now',()=>now);
 const order={id,createdAt:new Date(now).toISOString()};
 for(const value of [undefined,NaN,Infinity,-1,now+1,order.createdAt]){
  assert.throws(()=>forOrder('paypal',order,'success',value),{status:503});
 }
 await assert.rejects(startAttempt(attemptDatabase(()=>now+1000),'paypal',id,'create'),{status:503});
 await assert.rejects(startAttempt(async()=>{throw Error('synthetic SQL failure');},'paypal',id,'create'),{status:503});
});

for(const provider of ['airwallex','stripe','paypal']){
 test(provider+' return is order-bound and tampering, expiry and cross-provider use are rejected',async()=>{
  const token=issue(provider,id,now);
  assert.equal(verify(token,provider,id,now).orderId,id);
  assert.throws(()=>verify(token,provider,'TS-ANOTHER',now),{status:401});
  assert.throws(()=>verify(token,provider,id,now+49*3600000),{status:401});
  assert.throws(()=>verify(token,provider==='paypal'?'stripe':'paypal',id,now),{status:401});
  const [body,mac]=token.split('.');
  assert.throws(()=>verify(body+'.'+(mac[0]==='a'?'b':'a')+mac.slice(1),provider,id,now),{status:401});
  const target=new URL(url(provider,id,'cancelled',now));
  assert.equal(target.origin,'https://www.8tsun8.com');
  assert.equal(target.searchParams.get('order_id'),id);
  assert.equal(verify(target.searchParams.get('checkout_token'),provider,id,now).orderId,id);
  assert.equal(target.searchParams.get(provider==='airwallex'?'recover':provider+'_return'),provider==='airwallex'?'1':'cancelled');
  await assert.rejects(()=>recover(provider,id,'invalid'),{status:401});
 });
}
test('different browser recovers exact active wallet without creating a paid credential',()=>{
 const order=restore('airwallex',{
  order_snapshot:{id,customerEmail:'demo@example.com',items:[{petName:'DEMO',nfcProfile:{photoData:'[image not stored]'}}],airwallexOrderToken:'must-not-copy',stripeSessionId:'retired',paymentStatus:'paid'},
  status:'pending',payment_link_id:'int_test',payment_kind:'alipayhk',fps_attempt:2,fps_qr:{redirectUrl:'https://api.airwallex.com/pa/redirect/test'}
 },id);
 assert.equal(order.airwallexSessionId,'int_test');
 assert.equal(order.airwallexQrMethod,'alipayhk');
 assert.equal(order.airwallexSelectedMethod,'alipayhk');
 assert.equal(order.airwallexFpsAttempt,2);
 assert.equal(order.airwallexOrderToken,undefined);
 assert.equal(order.stripeSessionId,undefined);
 assert.equal(order.paymentStatus,'pending');
 assert.equal(order.items[0].nfcProfile.photoData,'');
});
test('provider cancellation retains retry attempt without reviving cancelled session',()=>{
 const order=restore('airwallex',{order_snapshot:{id},status:'cancelled',payment_link_id:'int_old',payment_kind:'fps',fps_attempt:3},id);
 assert.equal(order.airwallexSessionId,undefined);
 assert.equal(order.airwallexFpsAttempt,3);
});
test('paid database record is flagged for existing server verification, never client success',()=>{
 const order=restore('stripe',{order_snapshot:{id},status:'paid',stripe_session_id:'cs_live_mock',payment_method:'card'},id);
 assert.equal(order.paymentStatus,'pending');
 assert.equal(order.checkoutServerPaid,true);
 assert.equal(order.stripeOrderToken,undefined);
 assert.throws(()=>restore('stripe',{order_snapshot:{id:'TS-OTHER'}},id),{status:401});
});
test('return endpoint rejects wrong origins, GET and missing capabilities before database access',async()=>{
 const endpoint=require('../server/checkout-resume-endpoint');
 for(const [method,origin,expected] of [['GET','https://www.8tsun8.com',405],['POST','https://example.com',403],['POST','https://www.8tsun8.com',401]]){
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(v){this.code=v;return this;},json(v){this.body=v;return this;}};
  await endpoint({method,headers:{origin},body:{provider:'airwallex',orderId:id,token:'bad'}},res);
  assert.equal(res.code,expected);
  assert.match(res.headers['Cache-Control'],/no-store/);
  assert.equal(res.body.order,undefined);
 }
});
test('existing checkout API routes recovery without creating a payment session',async()=>{
 const endpoint=require('../api/create-checkout-session');
 const res={setHeader(){},status(value){this.code=value;return this;},json(value){this.body=value;return this;}};
 await endpoint({method:'POST',query:{action:'resumeCheckout'},headers:{origin:'https://www.8tsun8.com'},body:{provider:'airwallex',orderId:id,token:'invalid'}},res);
 assert.equal(res.code,401);
 assert.match(res.body.error,/Return link/);
});

function recoveryDatabase(t,{provider='paypal',retired,table=true,failure=false}={}){
 const env=process.env.DATABASE_URL;
 process.env.DATABASE_URL='postgresql://unused@mock.invalid/test';
 t.after(()=>{if(env===undefined)delete process.env.DATABASE_URL;else process.env.DATABASE_URL=env;});
 const calls=[];
 const source={email:'buyer@example.com',amount_cents:29900,payment_status:'retired',status:'cancelled',
  paypal_order_id:'PAYPALTEST12345',payment_link_id:'int_retired',fps_attempt:2,
  order_snapshot:{id,customerEmail:'buyer@example.com',items:[{petName:'Mock',decorItems:{front:[],back:[]}}],
   stripeSessionId:'cs_live_untrusted_snapshot',stripeOrderToken:'must-not-copy'}};
 const sql=async(strings,...values)=>{
  const query=strings.join('?').replace(/\s+/g,' ').trim();calls.push({query,values});
  if(query.includes(provider==='paypal'?'FROM tsun_paypal_orders':'FROM tsun_airwallex_orders'))return [source];
  if(query.startsWith('SELECT to_regclass'))return [{stripe_table:table?'tsun_stripe_orders':null}];
  if(query.includes('FROM tsun_stripe_orders')){
   assert.match(query,/status='cancelled'/);assert.match(query,/lower\(email\)=lower\(\?\)/);assert.match(query,/amount_cents=\?/);
   assert.deepEqual(values,[id,source.email,source.amount_cents]);
   if(failure)throw new Error('synthetic recovery database failure');
   return retired?[retired]:[];
  }
  throw new Error('Unexpected recovery SQL: '+query);
 };
 const path=require.resolve('@neondatabase/serverless');require(path);
 const dbModule=require.cache[path],original=dbModule.exports;
 dbModule.exports={...original,neon:()=>sql};
 t.after(()=>{dbModule.exports=original;});
 t.mock.method(global,'fetch',async()=>{throw new Error('Recovery must not call a payment provider');});
 return {source,calls};
}

test('signed PayPal recovery retains only a same-order, same-email, same-amount cancelled Stripe identity',async t=>{
 const retired={merchant_order_id:id,email:'BUYER@example.com',amount_cents:29900,status:'cancelled',stripe_session_id:'cs_live_verified_retired'};
 const {calls}=recoveryDatabase(t,{retired});
 const recovered=await recover('paypal',id,issue('paypal',id));
 assert.equal(recovered.stripeSessionId,retired.stripe_session_id);
 assert.equal(recovered.stripeSessionEmail,retired.email);
 assert.equal(recovered.stripeSessionRetired,true);assert.equal(recovered.stripeCheckoutPending,false);
 assert.equal(recovered.stripeOrderToken,undefined);assert.equal(recovered.paymentStatus,'pending');
 assert.equal(recovered.paypalOrderId,'PAYPALTEST12345');assert.equal(recovered.items[0].petName,'Mock');
 assert.equal(calls.length,3);
});

test('signed Airwallex recovery can retain the same confirmed-cancelled Stripe identity',async t=>{
 const retired={merchant_order_id:id,email:'buyer@example.com',amount_cents:29900,status:'cancelled',stripe_session_id:'cs_live_verified_retired'};
 recoveryDatabase(t,{provider:'airwallex',retired});
 const recovered=await recover('airwallex',id,issue('airwallex',id));
 assert.equal(recovered.stripeSessionId,retired.stripe_session_id);assert.equal(recovered.stripeSessionRetired,true);
 assert.equal(recovered.airwallexSessionId,undefined);assert.equal(recovered.airwallexFpsAttempt,2);
});

test('cross-provider recovery never enriches an active, paid, mismatched or malformed Stripe record',async t=>{
 const retired={merchant_order_id:id,email:'buyer@example.com',amount_cents:29900,status:'cancelled',stripe_session_id:'cs_live_verified_retired'};
 recoveryDatabase(t,{retired});
 for(const changed of [
  {status:'pending'},{status:'paid'},{status:'creating'},
  {email:'other@example.com'},{amount_cents:30200},{merchant_order_id:'TS-OTHER'},{stripe_session_id:'not-a-stripe-session'}
 ]){
  const original={...retired};Object.assign(retired,changed);
  const recovered=await recover('paypal',id,issue('paypal',id));
  assert.equal(recovered.stripeSessionId,undefined);assert.equal(recovered.stripeSessionRetired,undefined);
  Object.assign(retired,original);
 }
});

test('a missing optional Stripe table leaves signed recovery intact, while DB errors fail closed',async t=>{
 await t.test('absent table',async sub=>{
  const {calls}=recoveryDatabase(sub,{table:false});
  const recovered=await recover('paypal',id,issue('paypal',id));
  assert.equal(recovered.stripeSessionId,undefined);assert.equal(recovered.paypalOrderId,'PAYPALTEST12345');
  assert.equal(calls.length,2);
 });
 await t.test('failed table query',async sub=>{
  recoveryDatabase(sub,{failure:true});
  await assert.rejects(()=>recover('paypal',id,issue('paypal',id)),/synthetic recovery database failure/);
 });
});

test('invalid or cross-order return tokens cannot query retired Stripe metadata',async t=>{
 const {calls}=recoveryDatabase(t);
 await assert.rejects(()=>recover('paypal',id,issue('paypal','TS-OTHER')),{status:401});
 await assert.rejects(()=>recover('paypal',id,issue('airwallex',id)),{status:401});
 assert.equal(calls.length,0);
});

test('return from hosted checkout unlocks only its completed handoff',()=>{
 const vm=require('node:vm');
 const fs=require('node:fs');
 const window=new EventTarget(),document=new EventTarget();
 const order={id:'TS-BACK'},navigations=[],renders=[];
 const app=vm.createContext({window,document,currentOrder:order,
  location:{assign:url=>navigations.push(url)},renderPaymentOrder:value=>renders.push(value)});
 vm.runInContext(fs.readFileSync(require.resolve('../assets/tsun-checkout-return.js'),'utf8'),app);
 for(const signal of ['pageshow','popstate','visibilitychange']){
  const button={disabled:true};
  const dispatch=()=>signal==='visibilitychange'?document.dispatchEvent(new Event(signal)):window.dispatchEvent(new Event(signal));
  document.visibilityState='visible';
  dispatch();
  assert.equal(button.disabled,true);
  app.leaveForHostedCheckout('/hosted',button);
  document.visibilityState='hidden';document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(button.disabled,true);
  document.visibilityState='visible';dispatch();
  assert.equal(button.disabled,false);
  // Browsers can send both pageshow and visibilitychange on the same return.
  button.disabled=true;dispatch();
  assert.equal(button.disabled,true);
 }
 assert.deepEqual(navigations,Array(3).fill('/hosted'));
 assert.deepEqual(renders,Array(3).fill(order));
});
