import test from 'node:test';
import assert from 'node:assert/strict';
import {mountCard,mountWallet} from '../assets/tsun-express-wallet.mjs';

const flush=()=>new Promise(resolve=>setImmediate(resolve));
function deferred(){
 let resolve,reject;
 const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
 return {promise,resolve,reject};
}
function harness(t,{method='card',amount=30200,currency='hkd',formatted='HK$302.00',deferActions=false,confirm}={}){
 const events={},changes={},log=[],submissions=[],verified=[],errors=[],busy=[],unavailable=[];
 const session={clientSecret:'cs_live_fixture_secret_fixture',totalCents:30200,
  returnUrl:'https://www.8tsun8.com/?stripe_return=success&order_id=fixture&checkout_token=signed-fixture&session_id=cs_live_fixture'};
 let current=true,ready=0,cancelled=0,destroyed=0,elementType,options;
 const providerSession={currency,total:{total:{minorUnitsAmount:amount,get amount(){log.push('read-total');return formatted;}}}};
 const actions={getSession:()=>providerSession,confirm:async args=>{
  submissions.push(args);
  return confirm?confirm(args,submissions.length):{type:'success'};
 }};
 const loading=deferred();
 const element={on(name,handler){events[name]=handler;},mount(host){assert.equal(host,'#fixture');},destroy(){destroyed++;}};
 const checkout={
  createPaymentElement(value){elementType='card';options=value;return element;},
  createExpressCheckoutElement(value){elementType='wallet';options=value;return element;},
  loadActions:()=>deferActions?loading.promise:Promise.resolve({type:'success',actions}),
  on(name,handler){changes[name]=handler;}
 };
 const stripe={initCheckout(value){assert.equal(value.clientSecret,session.clientSecret);return checkout;}};
 const callbacks={
  current:()=>current,
  total(value){log.push(['display-total',value]);},
  ready(){log.push('ready');ready++;},
  unavailable(reason){unavailable.push(reason);},
  busy(value){busy.push(value);},
  error(message){errors.push(message);},
  verify(url){verified.push(url);},
  cancel(){cancelled++;}
 };
 const dispose=method==='card'?mountCard(stripe,session,'#fixture',callbacks)
  :mountWallet(stripe,session,method,'#fixture',callbacks);
 t.after(dispose);
 return {events,changes,log,submissions,verified,errors,busy,unavailable,session,actions,loading,dispose,
  get ready(){return ready;},get cancelled(){return cancelled;},get destroyed(){return destroyed;},
  get elementType(){return elementType;},get options(){return options;},
  stale(){current=false;},
  readyEvent(){events.ready(method==='card'?{}:{availablePaymentMethods:{[method]:true}});},
  async start(){this.readyEvent();await flush();},
  walletEvent(type=method==='applePay'?'apple_pay':'google_pay'){
   const value={expressPaymentType:type,failed:0,paymentFailed(){this.failed++;}};
   return value;
  }
 };
}

test('card form mounts only Payment Element, hides wallets and waits for a displayed Stripe total',async t=>{
 const h=harness(t,{deferActions:true});
 assert.equal(h.elementType,'card');
 assert.deepEqual(h.options.wallets,{applePay:'never',googlePay:'never',link:'never'});
 assert.equal(h.options.layout.defaultCollapsed,false);
 h.readyEvent();
 assert.equal(h.ready,0);
 await h.dispose.confirm();
 assert.equal(h.submissions.length,0);
 h.loading.resolve({type:'success',actions:h.actions});await flush();
 assert.deepEqual(h.log,['read-total',['display-total','HK$302.00'],'ready']);
 assert.equal(h.ready,1);
 await h.dispose.confirm();
 assert.equal(h.submissions.length,1);
 assert.equal(h.submissions[0].expressCheckoutConfirmEvent,undefined);
 assert.equal(h.submissions[0].redirect,'if_required');
 assert.equal(h.submissions[0].returnUrl,h.session.returnUrl);
});

for(const variation of [
 {name:'different amount',amount:29900},
 {name:'different currency',currency:'usd'},
 {name:'missing formatted total',formatted:''}
])test(`checkout with ${variation.name} cannot become ready or submit`,async t=>{
 const h=harness(t,variation);await h.start();
 assert.equal(h.ready,0);assert.equal(h.unavailable.length,1);
 assert.equal(h.log.some(value=>Array.isArray(value)&&value[0]==='display-total'),false);
 await h.dispose.confirm();assert.equal(h.submissions.length,0);
});

test('a changed server total invalidates an already ready card form',async t=>{
 const h=harness(t);await h.start();
 assert.equal(h.ready,1);
 h.changes.change({currency:'hkd',total:{total:{minorUnitsAmount:30500,amount:'HK$305.00'}}});
 await h.dispose.confirm();
 assert.equal(h.unavailable.length,1);assert.equal(h.submissions.length,0);
});

test('double clicking the card confirmation submits once and holds the lock until server verification',async t=>{
 const payment=deferred();
 const h=harness(t,{confirm:()=>payment.promise});await h.start();
 const first=h.dispose.confirm();await h.dispose.confirm();
 assert.equal(h.submissions.length,1);assert.deepEqual(h.busy,[true]);
 payment.resolve({type:'success'});await first;
 assert.deepEqual(h.verified,[h.session.returnUrl]);assert.deepEqual(h.busy,[true]);
 await h.dispose.confirm();assert.equal(h.submissions.length,1);
});

for(const code of ['card_declined','payment_intent_authentication_failure'])
 test(`${code} keeps the shopper on the form and unlocks an explicit retry`,async t=>{
  const h=harness(t,{confirm:(_args,count)=>count===1?{type:'error',error:{code,message:'Payment was not completed'}}:{type:'success'}});
  await h.start();await h.dispose.confirm();
  assert.deepEqual(h.errors,['Payment was not completed']);
  assert.deepEqual(h.verified,[]);assert.deepEqual(h.busy,[true,false]);
  await h.dispose.confirm();
  assert.equal(h.submissions.length,2);assert.deepEqual(h.verified,[h.session.returnUrl]);
  assert.deepEqual(h.busy,[true,false,true]);
 });

test('an uncertain network result verifies the existing signed session without unlocking a second charge',async t=>{
 const h=harness(t,{confirm:()=>{throw new TypeError('Connection lost');}});await h.start();
 await h.dispose.confirm();await h.dispose.confirm();
 assert.equal(h.submissions.length,1);assert.deepEqual(h.verified,[h.session.returnUrl]);
 assert.deepEqual(h.busy,[true]);assert.deepEqual(h.errors,[]);
});

for(const method of ['applePay','googlePay'])test(`${method} accepts only its own native confirmation event`,async t=>{
 const h=harness(t,{method});await h.start();
 assert.equal(h.elementType,'wallet');assert.equal(h.options.paymentMethods[method],'always');
 assert.equal(h.options.paymentMethods[method==='applePay'?'googlePay':'applePay'],'never');
 for(const alternative of ['link','amazonPay','paypal','klarna'])assert.equal(h.options.paymentMethods[alternative],'never');
 const wrong=h.walletEvent(method==='applePay'?'google_pay':'apple_pay');
 await h.events.confirm(wrong);
 assert.equal(wrong.failed,1);assert.equal(h.submissions.length,0);
 const right=h.walletEvent();await h.events.confirm(right);
 assert.equal(h.submissions.length,1);assert.equal(h.submissions[0].expressCheckoutConfirmEvent,right);
 assert.deepEqual(h.verified,[h.session.returnUrl]);
});

test('wallet cancellation before confirm permits retry but a cancel event during/after confirm never unlocks',async t=>{
 const payment=deferred();const h=harness(t,{method:'applePay',confirm:()=>payment.promise});await h.start();
 h.events.cancel();assert.equal(h.cancelled,1);assert.deepEqual(h.busy,[]);
 const first=h.events.confirm(h.walletEvent());h.events.cancel();
 assert.equal(h.cancelled,1);assert.deepEqual(h.busy,[true]);
 payment.resolve({type:'success'});await first;h.events.cancel();
 assert.equal(h.cancelled,1);assert.deepEqual(h.busy,[true]);assert.deepEqual(h.verified,[h.session.returnUrl]);
});

test('stale order or selection cannot confirm a mounted card form',async t=>{
 const h=harness(t);await h.start();h.stale();await h.dispose.confirm();
 assert.equal(h.submissions.length,0);assert.deepEqual(h.busy,[]);
});

test('destroying before async actions load prevents late total, ready and confirmation callbacks',async t=>{
 const h=harness(t,{deferActions:true});h.readyEvent();h.dispose();
 h.loading.resolve({type:'success',actions:h.actions});await flush();
 await h.dispose.confirm();h.readyEvent();
 assert.equal(h.destroyed,1);assert.deepEqual(h.log,[]);assert.equal(h.ready,0);
 assert.deepEqual(h.unavailable,[]);assert.equal(h.submissions.length,0);
});

test('unavailable wallet remains an unavailable wallet and never creates a card fallback',async t=>{
 const h=harness(t,{method:'googlePay'});
 h.events.ready({availablePaymentMethods:null});await flush();
 await h.events.confirm(h.walletEvent());
 assert.equal(h.elementType,'wallet');assert.equal(h.ready,0);
 assert.deepEqual(h.unavailable,['unavailable']);assert.equal(h.submissions.length,0);
});
