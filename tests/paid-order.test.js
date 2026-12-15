'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const logic=readFileSync(join(__dirname,'../scripts/paid-order.js'),'utf8');
const flow=vm.runInNewContext(logic+'\npaidOrderFlow');

function sample(extra={}){
  return {id:'A1',paymentStatus:'paid',payMethod:'Stripe',stripeSessionId:'s',stripeOrderToken:'ok',...extra};
}
function run(overrides={}){
  const calls=[];
  let saved;
  const complete=flow({
    lock:(_,f)=>f(),ready:()=>true,save:o=>{saved=structuredClone(o);},
    lookup:()=>saved,show:state=>calls.push(state),missing:()=>calls.push('missing'),
    createProfile:async()=>{calls.push('create');return {publicUrl:'https://example.org/p/demo'};},
    submit:async()=>{calls.push('submit');return {ok:true,queued:true};},
    ...overrides
  });
  return {complete,calls};
}
test('only verified, non-sandbox purchases enter the automatic path',async()=>{
  const {complete,calls}=run();
  for(const patch of [{paymentStatus:'pending'},{isDemo:true},{stripeSessionId:''},{stripeOrderToken:''},
      {payMethod:'PayPal'},{payMethod:'Airwallex'},{profileNeedsReplacement:true}]){
    await complete(sample(patch));
  }
  assert.deepEqual(calls,[]);
});
for(const method of [{payMethod:'Stripe'},{payMethod:'Airwallex',airwallexSessionId:'a',airwallexOrderToken:'t'},
    {payMethod:'PayPal',paypalOrderId:'p',paypalOrderToken:'t'}]){
  test(method.payMethod+' returns concurrently and is reopened without duplicating the job',async()=>{
    const {complete,calls}=run();
    const order=sample(method);
    await Promise.all([complete(order),complete(order)]);
    assert.deepEqual(calls,['working','create','submit','done']);
    assert.equal(order.status,'资料已完善');
    await complete(sample(method));
    assert.equal(calls.filter(c=>c==='create'||c==='submit').length,2);
    assert.equal(calls.at(-1),'done');
  });
}
test('a failed submission reuses the saved profile on reload and awaits acceptance',async()=>{
  let submitted=0;
  const {complete,calls}=run({submit:async order=>{
    assert.ok(order.cloudProfile.publicUrl);
    return ++submitted===1?{ok:false}:{ok:true,customerSent:true,merchantSent:true};
  }});
  await complete(sample());
  assert.deepEqual(calls,['working','create','retry']);
  await complete(sample());
  assert.deepEqual(calls,['working','create','retry','working','done']);
  assert.equal(submitted,2);
});
test('a bare 200 is not an acknowledgement',async()=>{
  const {complete,calls}=run({submit:async()=>({ok:true})});
  await complete(sample());
  assert.equal(calls.at(-1),'retry');
});
test('missing details and profile failures cannot report success',async()=>{
  for(const [overrides,end] of [[{ready:()=>false},'missing'],[{createProfile:async()=>{throw Error('offline');}},'retry']]){
    const {complete,calls}=run(overrides);
    await complete(sample());
    assert.deepEqual(calls,['working',end]);
  }
});
test('a previous payment cannot provide another checkout’s profile',async()=>{
  const {complete,calls}=run();
  await complete(sample());
  await complete(sample({stripeSessionId:'different'}));
  assert.equal(calls.filter(c=>c==='create').length,2);
});
