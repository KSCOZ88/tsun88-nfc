'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {rates,checkoutShipping}=require('../server/order-shipping');
const provenance=require('../server/shipping-rate-provenance.json');
const {summary}=require('../server/airwallex-checkout');
const {pricing,verifyPaidSession}=require('../server/stripe-orders');
const {render}=require('../server/email-template');

// ISO 3166-1 coverage, checked against CLDR's regular regions and numeric territory codes.
const isoCodes=`AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW`.split(' ');
const item={petName:'Lucky',designVersion:2,contactFont:'classic',decorItems:{front:[],back:['heart','star','cloud','flower','stud','ribbon'].map((key,index)=>({key,slot:index+1}))}};
function address(country,fields={}) {
  const rate=rates.destinations[country];
  const value={id:'TS20261215-GLOBAL-TEST',customerEmail:'buyer@example.test',items:[item],language:'en',
    pricingVersion:rates.pricingVersion,shippingDestination:country,shipName:'Test Buyer',shipPhone:'+12025550168',
    shippingStreet:'12 Example Street',shippingCity:rate?.requireCity?'Test City':'',
    shippingRegion:rate?.requireRegion?'Test State':'',shippingPostalCode:rate?.requirePostal?'12345':'',...fields};
  value.shipAddress=[value.shippingStreet.trim(),[value.shippingCity.trim(),value.shippingRegion.trim(),value.shippingPostalCode.trim()].filter(Boolean).join(', '),rate?.en].filter(Boolean).join('\n');
  return value;
}

test('all 249 ISO destinations have bilingual labels, a quoted fee and the same explicit address rules for both clients',()=>{
  assert.equal(isoCodes.length,249);
  assert.deepEqual(Object.keys(rates.destinations).sort(),isoCodes);
  assert.deepEqual(Object.keys(provenance.destinations).sort(),isoCodes);
  for(const [country,rate] of Object.entries(rates.destinations)){
    assert.ok(typeof rate.en==='string'&&rate.en.trim(),country+' English label');
    assert.ok(typeof rate.zh==='string'&&rate.zh.trim(),country+' Chinese label');
    assert.ok(Number.isSafeInteger(rate.cents)&&rate.cents>=0,country+' payable shipping fee');
    for(const key of ['requireCity','requireRegion','requirePostal'])assert.equal(typeof rate[key],'boolean',country+' '+key);
    const checked=checkoutShipping(address(country));
    assert.equal(checked.destination,country);
    assert.equal(checked.shippingCents,rate.cents);
    assert.equal(checked.shippingAddress.address.country_code,country);
  }
});

test('published 100 g postage, retail rounding and fallback remain traceable without changing historic v3 fees',()=>{
  assert.equal(provenance.publishedRateSource.effectiveFrom,'2026-10-30');
  assert.equal(provenance.referenceParcelGrams,100);
  const counts={};
  for(const [country,record] of Object.entries(provenance.destinations)){
    counts[record.method]=(counts[record.method]||0)+1;
    assert.equal(record.retailCents,rates.destinations[country].cents,country);
    assert.equal(record.warehouse,rates.destinations[country].warehouse,country);
    if(record.method==='published-postage-plus-handling'){
      assert.ok(Number.isSafeInteger(record.postageCents100g)&&record.postageCents100g>0,country);
      assert.equal(record.retailCents,Math.ceil((record.postageCents100g+1000)/1000)*1000,country);
    }else if(record.method==='merchant-global-fallback')assert.equal(record.retailCents,9800,country);
  }
  assert.deepEqual(counts,{'historic-v3':11,'mainland-budget':1,'merchant-global-fallback':52,'published-postage-plus-handling':185});
  assert.equal(rates.destinations.CN.cents,3800);
  assert.equal(rates.destinations.CN.warehouse,'SZ');
  assert.equal(provenance.destinations.MO.postageCents100g,3420);
  assert.equal(provenance.destinations.TW.postageCents100g,3990);
  assert.equal(provenance.destinations.NZ.postageCents100g,5010);
  assert.equal(rates.destinations.MO.cents,5000);
  assert.equal(rates.destinations.TW.cents,5000);
  assert.equal(rates.destinations.NZ.cents,7000);
  // The Finland postal row is not silently applied to Åland, nor a partial island group to a wider ISO territory.
  for(const country of ['AX','FM','PW','MP','SJ','VG'])assert.equal(provenance.destinations[country].method,'merchant-global-fallback');
});

test('Mainland China and newly listed countries use the same total and destination binding across payments and receipts',()=>{
  for(const country of ['CN','MO','TW','NZ','AE','BR','IN','ZA','AQ']){
    const order=address(country,{items:[item,item]});
    const expected=77600+rates.destinations[country].cents;
    const stripe=pricing(order),airwallex=summary(order);
    assert.equal(stripe.totalCents,expected,country);
    assert.equal(airwallex.totalCents,expected,country);
    assert.equal(airwallex.shippingBinding,stripe.shippingBinding,country);
    assert.equal(render(order).total,expected/100,country);
    const session={payment_status:'paid',client_reference_id:order.id,customer_email:order.customerEmail,
      currency:'hkd',amount_total:expected,metadata:{order_id:order.id,item_count:'2',decor_count:'0',shipping_binding:stripe.shippingBinding}};
    assert.equal(verifyPaidSession(session,order).totalCents,expected,country);
  }
  assert.notEqual(checkoutShipping(address('MO')).shippingBinding,checkoutShipping(address('TW')).shippingBinding);
});

test('all original v3 quotes retain their exact pre-change shipping hash and can verify a paid Stripe session',()=>{
  // Fixed outputs captured from be177cd81ec471b3ecbf9d8c999a4dbb5769aeef before this change.
  const frozen={
    HK:[0,'a09c74f67156e132da4434dad8e979d73b393b761faae857847813bf2bfeb987'],
    US:[7800,'6df6ca73c81b952f291be750dad7a5535920d4c8ffc15e43134f732186ea85d8'],
    CA:[9400,'5765671b9d63d6a1d1af593fc3426398e93414995929a2602d4aeb138040e2b9'],
    GB:[8200,'1a266972ab2c294c7b1d569d9aa2d214f38eb070da02ed6ceb206db06c83de60'],
    DE:[7700,'1a5dac457f23cdcd7ae75a5192575ef417080e3f261ff3e7f3835fc439ece117'],
    FR:[7700,'8fe48ec04b994805bd202791578d3db3b44e527825b0b4dc6e6d9b9e98531424'],
    JP:[5500,'c9a6a86ae9468480471d46df036f711f27584edb738ce7b95b9768971683619f'],
    KR:[5500,'837c3ae18dc3dc12e5471644f6564c0ecc8c23f7a55ad758c822914290108766'],
    SG:[4700,'593a7b38fad0140a8147351b35794fa071ee51bb53d64ae3338f5e09673256f2'],
    MY:[4700,'02b3514c263493b07f06cc46b4ad8acfc5c8fe8632712914faacb12267142fe4'],
    AU:[7800,'5f02084dfdf61385d77ff87bd71860b382382e37fdca37b3eb49c322e6dbd309']
  };
  assert.equal(rates.pricingVersion,3);
  for(const [country,[shippingCents,shippingBinding]] of Object.entries(frozen)){
    const order=address(country,{shippingCity:country==='HK'?'':'Test City',
      shippingRegion:['US','CA','AU'].includes(country)?'Test State':'',shippingPostalCode:country==='HK'?'':'12345'});
    assert.equal(checkoutShipping(order).shippingCents,shippingCents,country);
    assert.equal(checkoutShipping(order).shippingBinding,shippingBinding,country);
    const total=38800+shippingCents;
    const session={payment_status:'paid',client_reference_id:order.id,customer_email:order.customerEmail,
      currency:'hkd',amount_total:total,metadata:{order_id:order.id,item_count:'1',decor_count:'0',shipping_binding:shippingBinding}};
    assert.equal(verifyPaidSession(session,order).totalCents,total,country);
    assert.equal(render(order).total,total/100,country);
  }
});

test('places without mandatory postcodes are not blocked, and city-states need no invented city',()=>{
  for(const country of ['HK','MO','AE','IE'])assert.doesNotThrow(()=>checkoutShipping(address(country,{shippingPostalCode:''})),country);
  for(const country of ['HK','MO','SG','AE'])assert.doesNotThrow(()=>checkoutShipping(address(country,{shippingCity:''})),country);
  assert.doesNotThrow(()=>checkoutShipping(address('CN',{shippingStreet:'中山路1號',shippingCity:'深圳市',shippingRegion:'廣東省',shippingPostalCode:'518000'})));
  assert.throws(()=>checkoutShipping(address('CN',{shippingRegion:''})),{status:422,field:'shippingRegion'});
  assert.throws(()=>checkoutShipping(address('TW',{shippingPostalCode:''})),{status:422,field:'shippingPostalCode'});
  assert.throws(()=>checkoutShipping(address('US',{shippingCity:''})),{status:422,field:'shippingCity'});
  assert.throws(()=>checkoutShipping(address('AE',{shippingRegion:''})),{status:422,field:'shippingRegion'});
});

test('invalid or changed address fields are rejected with an actionable field instead of a confirmation loop',()=>{
  for(const country of ['', 'ZZ', 'cn', ' CN ', '__proto__', null, ['CN']]){
    assert.throws(()=>checkoutShipping({...address('CN'),shippingDestination:country}),{status:422,field:'shippingDestination'});
  }
  const failures=[['shipName',''],['shipPhone','1234'],['shippingStreet','   '],['shippingCity',''],['shippingRegion',''],['shippingPostalCode','']];
  for(const [field,value] of failures)assert.throws(()=>checkoutShipping(address('CN',{[field]:value})),{status:422,field});
  assert.throws(()=>checkoutShipping(address('CN',{shippingStreet:'x'.repeat(281)})),{status:422,field:'shippingStreet'});
  assert.throws(()=>checkoutShipping(address('CN',{shippingPostalCode:'x'.repeat(25)})),{status:422,field:'shippingPostalCode'});
  assert.throws(()=>checkoutShipping({...address('CN'),shipAddress:'Another address'}),{status:422,field:'shippingStreet'});
  assert.throws(()=>checkoutShipping(address('CN',{shippingRegion:''})),/state, province or region/);
  assert.throws(()=>checkoutShipping(address('CN',{language:'zh-Hant',shippingRegion:''})),/省、州或地區/);
});

test('missing or negative merchant rates fail safely without saying the destination is unsupported',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../server/order-shipping.js'),'utf8');
  for(const cents of [null,-1,Infinity,1.5,'3800']){
    const custom=structuredClone(rates);custom.destinations.CN.cents=cents;
    const module={exports:{}};
    vm.runInNewContext(source,{module,process,require:name=>name==='./shipping-rates.json'?custom:require(name)});
    assert.throws(()=>module.exports.checkoutShipping(address('CN')),error=>error.status===503&&error.field==='shippingDestination'&&/could not be calculated/.test(error.message));
  }
});
