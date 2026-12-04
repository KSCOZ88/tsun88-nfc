'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const checkout=require('../server/airwallex-checkout');
const store=require('../server/airwallex-order-store');
const locks=require('../server/payment-attempt-lock');
locks.ensurePaymentLocks=async()=>{};

process.env.VERCEL_ENV='production';
process.env.AIRWALLEX_API_KEY='synthetic-airwallex-key';
process.env.AIRWALLEX_CLIENT_ID='synthetic-airwallex-client';
process.env.AIRWALLEX_ACCOUNT_ID='acct_synthetic_lock';
const order={id:'TS-LOCK-TEST',customerEmail:'test@example.com',items:[{decorItems:{front:[],back:[]}}]};
const s=checkout.summary(order),intentId='int_synthetic_lock';
let fixture;

async function sql(strings,...values){
 const query=strings.join('');
 fixture.sql.push(query);
 if(query.includes('SELECT order_binding,status,payment_kind')||query.includes('SELECT status,fps_attempt,payment_link_id'))return fixture.row?[{...fixture.row}]:[];
 if(query.includes('INSERT INTO tsun_airwallex_orders')){
  if(!fixture.row&&values[5]===0&&values[6]===null)fixture.row={order_binding:s.binding,payment_kind:values[4],status:'cancelled',fps_attempt:1,payment_link_id:null};
  return [];
 }
 if(query.includes("SET status='cancelled',fps_qr=NULL")){
  const row=fixture.row;
  if(row&&values[0]===order.id&&row.fps_attempt===values[1]&&row.payment_kind===values[2]&&row.payment_link_id===values[3]&&['creating','pending'].includes(row.status)){
   row.status='cancelled';row.fps_attempt++;row.fps_qr=null;
   return [{fps_attempt:row.fps_attempt}];
  }
  return [];
 }
 if(query.includes('DELETE FROM tsun_airwallex_orders')||query.includes("UPDATE tsun_airwallex_orders SET status='cancelled'")){
  const row=fixture.row;
  if(row&&values[0]===order.id&&row.payment_kind===values[1]&&row.fps_attempt===values[2]&&row.status==='creating'&&!row.payment_link_id){
   if(query.includes('DELETE'))fixture.row=null;
   else row.status='cancelled';
  }
  return [];
 }
 if(query.includes('CREATE TABLE IF NOT EXISTS tsun_checkout_return_attempts'))return [];
 if(query.includes('INSERT INTO tsun_checkout_return_attempts'))return [{started_at:new Date().toISOString()}];
 throw Error('Unexpected SQL in lock test: '+query);
}
store.db=()=>sql;
store.fpsSchema=async()=>{};
store.begin=async (_order,kind)=>{
 let fresh=false;
 if(!fixture.row){fixture.row={order_binding:s.binding,payment_kind:kind,status:'creating',fps_attempt:0,payment_link_id:null};fresh=true;}
 else if(fixture.row.status==='cancelled'){fixture.row.status='creating';fixture.row.payment_kind=kind;fixture.row.payment_link_id=null;fresh=true;}
 return {s,sql,fresh,attempt:fixture.row.fps_attempt,...(!fresh?{existing:{...fixture.row}}:{})};
};
store.complete=async (_lease,link)=>{fixture.row.payment_link_id=link.paymentLinkId;fixture.row.status='pending';};
checkout.retireSession=async id=>{fixture.providerCalls.push({action:'retire-unionpay',id});return fixture.unionpayOutcome??null;};
locks.getPaymentAttempt=async()=>fixture.lock;
locks.claimPaymentAttempt=async (_sql,identity)=>{
 fixture.claims.push(identity);
 if(fixture.rejectClaim)throw Object.assign(Error('Another payment owns this order.'),{status:409});
 fixture.lock={...identity,state:'active'};
 return fixture.lock;
};
locks.releasePaymentAttempt=async (_sql,identity)=>{
 fixture.releases.push(identity);
 const match=fixture.lock?.provider===identity.provider&&fixture.lock?.attemptId===identity.attemptId;
 if(match)fixture.lock.state='retired';
 return {released:match};
};
locks.paidAttemptQuery=async (_sql,identity)=>{fixture.paid.push(identity);fixture.lock={...identity,state:'paid'};return [];};
const {prepare,cancel}=require('../server/airwallex-fps');

function setup(t,{row,lock,rejectClaim=false,initialStatus='REQUIRES_CUSTOMER_ACTION',cancelStatus='CANCELLED',cancelNetworkError=false,unionpayOutcome}={}){
 fixture={row,lock,rejectClaim,unionpayOutcome,sql:[],claims:[],releases:[],paid:[],providerCalls:[]};
 let status=initialStatus;
 t.mock.method(global,'fetch',async (url,options={})=>{
  const path=new URL(url).pathname;
  if(path.endsWith('/authentication/login'))return Response.json({token:'synthetic-token'});
  fixture.providerCalls.push({path,body:options.body&&JSON.parse(options.body)});
  if(path.endsWith('/cancel')){
   if(cancelNetworkError)throw Error('synthetic timeout');
   status=cancelStatus;
  }
  return Response.json({id:intentId,status,currency:'HKD',amount:299,merchant_order_id:order.id,
   metadata:{order_binding:s.binding,checkout_method:'8tsun8_fps'},latest_payment_attempt:{payment_method:{type:'fps'},captured_amount:299}});
 });
 return fixture;
}
const stored=(changes={})=>({order_binding:s.binding,payment_kind:'fps',status:'pending',fps_attempt:2,payment_link_id:intentId,...changes});
const owned=attempt=>({orderId:order.id,provider:'airwallex',attemptId:'airwallex:'+attempt,state:'active'});

test('a rejected cross-provider claim rolls back only a fresh unstarted order',async t=>{
 const state=setup(t,{rejectClaim:true,lock:{provider:'paypal',attemptId:'paypal:0',state:'active'}});
 await assert.rejects(prepare(order,'fps'),{status:409});
 assert.equal(state.row,null);
 assert.equal(state.providerCalls.length,0);
 assert.equal(state.releases.length,0);
 assert.equal(state.claims[0].attemptId,'airwallex:0');
 assert.equal(state.claims[0].replaceOwnActive,false);
});

test('a blocked new attempt restores its cancelled row and preserves the server attempt number',async t=>{
 const state=setup(t,{row:stored({status:'cancelled',payment_link_id:null}),rejectClaim:true});
 await assert.rejects(prepare({...order,airwallexFpsAttempt:2},'fps'),{status:409});
 assert.equal(state.row.status,'cancelled');
 assert.equal(state.row.fps_attempt,2);
 assert.equal(state.claims[0].attemptId,'airwallex:2');
 assert.equal(state.claims[0].replaceOwnActive,true);
 assert.equal(state.providerCalls.length,0);
});

test('resuming an existing active QR must claim the lock without deleting its order on conflict',async t=>{
 const state=setup(t,{row:stored(),rejectClaim:true});
 await assert.rejects(prepare({...order,airwallexFpsAttempt:2},'fps'),{status:409});
 assert.equal(state.row.status,'pending');
 assert.equal(state.row.payment_link_id,intentId);
 assert.equal(state.claims[0].replaceOwnActive,false);
 assert.equal(state.providerCalls.length,0);
});

test('a creation without a provider ID stays pending and cannot release another payment channel',async t=>{
 const state=setup(t,{row:stored({status:'creating',payment_link_id:null}),lock:owned(2)});
 assert.deepEqual(await cancel({...order,airwallexFpsAttempt:2},'fps'),{pending:true});
 assert.equal(state.row.status,'creating');
 assert.equal(state.row.fps_attempt,2);
 assert.equal(state.providerCalls.length,0);
 assert.equal(state.releases.length,0);
 assert.equal(state.lock.state,'active');
});

test('an absent order with an existing lock cannot be treated as never created',async t=>{
 const state=setup(t,{lock:owned(0)});
 assert.deepEqual(await cancel(order,'fps'),{pending:true});
 assert.equal(state.row,undefined);
 assert.equal(state.releases.length,0);
 assert.equal(state.sql.some(query=>query.includes('INSERT INTO tsun_airwallex_orders')),false);
});

test('an initial cancel may fence an order that has neither a row nor a payment owner',async t=>{
 const state=setup(t);
 assert.deepEqual(await cancel(order,'fps'),{cancelled:true,attempt:1});
 assert.equal(state.row.status,'cancelled');
 assert.equal(state.providerCalls.length,0);
 assert.equal(state.releases.length,0);
});

test('confirmed provider cancellation releases the original attempt after incrementing the order attempt',async t=>{
 const state=setup(t,{row:stored(),lock:owned(2)});
 assert.deepEqual(await cancel({...order,airwallexFpsAttempt:2},'fps'),{cancelled:true,attempt:3});
 assert.equal(state.row.fps_attempt,3);
 assert.equal(state.lock.state,'retired');
 assert.deepEqual(state.releases,[{orderId:order.id,provider:'airwallex',attemptId:'airwallex:2'}]);
 assert.equal(state.providerCalls.filter(call=>call.path?.endsWith('/cancel')).length,1);
});

test('a payment that succeeds during cancellation marks the lock paid and never releases it',async t=>{
 const state=setup(t,{row:stored(),lock:owned(2),cancelStatus:'SUCCEEDED'});
 assert.deepEqual(await cancel({...order,airwallexFpsAttempt:2},'fps'),{paid:true,id:intentId});
 assert.equal(state.releases.length,0);
 assert.equal(state.lock.state,'paid');
 assert.equal(state.paid[0].attemptId,'airwallex:2');
 assert.equal(state.row.status,'pending');
});

test('an uncertain cancellation never retires the local attempt or releases its lock',async t=>{
 const state=setup(t,{row:stored(),lock:owned(2),cancelNetworkError:true});
 await assert.rejects(cancel({...order,airwallexFpsAttempt:2},'fps'),{status:503});
 assert.equal(state.row.status,'pending');
 assert.equal(state.row.fps_attempt,2);
 assert.equal(state.releases.length,0);
 assert.equal(state.lock.state,'active');
});

test('UnionPay cancellation releases only a confirmed inactive session and protects completed payment',async t=>{
 for(const paid of [false,true]){
  const state=setup(t,{row:stored({payment_kind:'unionpay'}),lock:owned(2),unionpayOutcome:paid?{paid:true,id:intentId}:null});
  const result=await cancel({...order,airwallexFpsAttempt:2},'unionpay');
  assert.equal(state.providerCalls[0].action,'retire-unionpay');
  assert.equal(state.releases.length,paid?0:1);
  assert.equal(state.lock.state,paid?'paid':'retired');
  assert.equal(paid?result.paid:result.cancelled,true);
 }
});

test('a repeated old cancel callback cannot release a newer active attempt',async t=>{
 const state=setup(t,{row:stored({status:'cancelled',fps_attempt:3}),lock:owned(3),initialStatus:'CANCELLED'});
 assert.deepEqual(await cancel({...order,airwallexFpsAttempt:2},'fps'),{cancelled:true,attempt:3});
 assert.equal(state.releases[0].attemptId,'airwallex:2');
 assert.equal(state.lock.attemptId,'airwallex:3');
 assert.equal(state.lock.state,'active');
});
