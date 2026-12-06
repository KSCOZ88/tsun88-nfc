'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {summary}=require('../server/airwallex-checkout');
const {pricing,verifyPaidSession}=require('../server/stripe-orders');
const {render}=require('../server/email-template');

const defaultShapes=['heart','star','cloud','flower','stud','ribbon'];
const modern={
  petName:'Lucky',designVersion:2,contactFont:'classic',
  decorItems:{front:[],back:defaultShapes.map((key,index)=>({key,slot:index+1}))}
};
const legacy={petName:'Lucky',contactFont:'rounded',decorItems:{front:[{key:'heart'}],back:[{key:'star'}]}};
const order=(...items)=>({id:'TS20261206-TEST',customerEmail:'orders@example.test',items});

test('one or more six-charm tags charge only the base price, with no provider surcharge',()=>{
  const customised={...modern,decorItems:{front:[],back:modern.decorItems.back.map(charm=>({...charm,key:'cloud'}))}};
  const current=order(modern,customised);
  const airwallex=summary(current);
  assert.deepEqual(pricing(current),{itemCount:2,decorCount:0,totalCents:59800});
  assert.equal(airwallex.totalCents,59800);
  assert.equal(airwallex.decorCount,0);
  assert.equal(summary(order(customised)).binding,summary(order(modern)).binding);
  assert.equal(render(current).total,598);
  assert.match(render(current).text,/Decorations: 12 included/);
});

test('pre-change checkouts retain their amount, metadata, and Airwallex binding',()=>{
  const saved=order(legacy);
  assert.deepEqual(pricing(saved),{itemCount:1,decorCount:2,totalCents:30500});
  assert.equal(summary(saved).binding,createHash('sha256').update([saved.id,saved.customerEmail,1,2].join('|')).digest('hex'));
  assert.equal(render(saved).total,305);
  assert.match(render(saved).text,/Decorations: 2 × HK\$3/);
  const stripeSession={
    payment_status:'paid',client_reference_id:saved.id,customer_email:saved.customerEmail,
    currency:'hkd',amount_total:30500,metadata:{order_id:saved.id,item_count:'1',decor_count:'2'}
  };
  assert.equal(verifyPaidSession(stripeSession,saved).totalCents,30500);
  assert.equal(summary(order(legacy,modern)).totalCents,60400);
});

test('providers reject a modern tag with front charms, missing slots, or an invalid shape',()=>{
  const invalid=[
    {...modern.decorItems,front:[{key:'heart',slot:1}]},
    {...modern.decorItems,back:modern.decorItems.back.slice(0,5)},
    {...modern.decorItems,back:modern.decorItems.back.map(charm=>({...charm,slot:1}))},
    {...modern.decorItems,back:modern.decorItems.back.map(charm=>({...charm,key:'invalid'}))}
  ];
  for(const decorItems of invalid){
    const request=order({...modern,decorItems});
    assert.throws(()=>summary(request),{status:422});
    assert.throws(()=>pricing(request),{status:422});
  }
});
