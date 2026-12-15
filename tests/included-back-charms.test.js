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

const rateSheet=require('../server/shipping-rates.json');
function delivered(country='US',items=[modern]){
  const local=country!=='HK';
  const shippingStreet='12 Example Street';
  const shippingCity=local?'Test City':'';
  const shippingRegion=local?'CA':'';
  const shippingPostalCode=local?'12345':'';
  return {...order(...items),pricingVersion:rateSheet.pricingVersion,shippingDestination:country,
    shipName:'Test Buyer',shipPhone:'+12025550168',shippingStreet,shippingCity,shippingRegion,shippingPostalCode,
    shipAddress:[shippingStreet,[shippingCity,shippingRegion,shippingPostalCode].filter(Boolean).join(', '),
      rateSheet.destinations[country]?.en].filter(Boolean).join('\n')};
}

test('current checkout charges HK$388 per tag and a single destination rate across gateways and emails',()=>{
  const expected={HK:0,US:7800,CA:9400,GB:8200,DE:7700,FR:7700,JP:5500,KR:5500,SG:4700,MY:4700,AU:7800};
  for(const [destination,shipping] of Object.entries(expected)){
    const request=delivered(destination,[modern,modern]);
    assert.equal(summary(request).shippingCents,shipping);
    assert.equal(summary(request).totalCents,77600+shipping);
    assert.equal(pricing(request).totalCents,77600+shipping);
    assert.equal(render(request).total,(77600+shipping)/100);
  }
});

test('new orders require complete delivery details, and even destinations with equal rates bind separately',()=>{
  const request=delivered();
  const unpaid={...request,shippingDestination:'',shipAddress:''};
  assert.throws(()=>summary(unpaid),{status:422});
  assert.equal(pricing(delivered('CN')).shippingCents,3800);
  assert.throws(()=>summary({...request,shipAddress:'changed address'}),{status:422});
  assert.notEqual(summary(delivered('DE')).binding,summary(delivered('FR')).binding);
  const stripe=pricing(request);
  const payment={payment_status:'paid',client_reference_id:request.id,customer_email:request.customerEmail,
    currency:'hkd',amount_total:stripe.totalCents,metadata:{order_id:request.id,item_count:'1',decor_count:'0',
      shipping_binding:stripe.shippingBinding}};
  assert.equal(verifyPaidSession(payment,request).totalCents,46600);
  assert.throws(()=>verifyPaidSession(payment,delivered('AU')),{status:409});
});

test('production can resume an existing legacy quote but cannot create one at the historic price',async t=>{
  const {requireCurrentOffer}=require('../server/order-shipping');
  const savedEnv=process.env.VERCEL_ENV;
  process.env.VERCEL_ENV='production';
  t.after(()=>{if(savedEnv===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=savedEnv;});
  const legacyOrder=order(legacy);
  const sql=async()=>[{stripe:'tsun_stripe_orders'}];
  sql.query=async(query,values)=>{
    assert.match(query,/order_snapshot.*pricingVersion/);
    assert.deepEqual(values,[legacyOrder.id,legacyOrder.customerEmail,30500]);
    return [];
  };
  const amount=value=>pricing(value).totalCents;
  await assert.rejects(()=>requireCurrentOffer(legacyOrder,amount,()=>sql),{status:409});
  sql.query=async()=>[{ok:1}];
  await requireCurrentOffer(legacyOrder,amount,()=>sql);
  await requireCurrentOffer(delivered(),amount,()=>assert.fail('Current offer needs no legacy lookup'));
});
