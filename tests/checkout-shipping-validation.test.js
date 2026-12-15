'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {rates,checkoutShipping}=require('../server/order-shipping');
const source=fs.readFileSync(require.resolve('../assets/tsun-checkout-shipping.js'),'utf8');
const fieldIds={shippingDestination:'checkoutShippingDestination',shipName:'checkout-shipName',shipPhone:'checkout-shipPhone',
  shipAddress:'checkout-shipAddress',shippingCity:'checkout-shippingCity',shippingRegion:'checkout-shippingRegion',shippingPostalCode:'checkout-shippingPostalCode'};

function setup(options={}){
  const elements=new Map(),saved=[],events=[],focus=[],scroll=[];
  function classList(){
    const names=new Set();
    return {toggle(name,on){if(on===undefined)on=!names.has(name);if(on)names.add(name);else names.delete(name);return on;},
      contains:name=>names.has(name),add:name=>names.add(name),remove:name=>names.delete(name)};
  }
  function element(id){
    const attributes={},listeners={},field={classList:classList()};
    return {id,attributes,listeners,value:'',hidden:false,disabled:false,required:false,textContent:'',dataset:{},style:{},classList:classList(),
      setAttribute(name,value){attributes[name]=String(value);},removeAttribute(name){delete attributes[name];},getAttribute(name){return attributes[name]??null;},
      addEventListener(name,handler){listeners[name]=handler;},closest:()=>field,
      focus(config){focus.push({id,config});},scrollIntoView(config){scroll.push({id,config});},
      reportValidity(){throw new Error('Delivery errors must remain visible beside their fields.');}};
  }
  const ids=['tsun-shipping-rates','checkoutShipment','checkoutShipmentFields','checkoutShippingStatus',
    'checkoutShippingLocality','customerEmail','checkout','priceShippingLine','checkoutFinalTotal','priceShippingAmount','checkoutDesktopAmounts',
    'checkoutDesktopSubtotal','checkoutDesktopShipping',...Object.values(fieldIds),...Object.values(fieldIds).map(id=>id+'Error')];
  for(const id of ids)elements.set(id,element(id));
  const get=id=>elements.get(id);
  const shippingRates=options.rates||rates;
  get('tsun-shipping-rates').textContent=JSON.stringify(shippingRates);
  get('checkoutShippingDestination').options=['',...Object.keys(shippingRates.destinations)].map(value=>({value,textContent:''}));
  get('checkout').classList.add('active');
  const window={TsunI18n:{locale:options.language||'en'},matchMedia:()=>({matches:true}),
    addEventListener(name,handler){window[name]=handler;},dispatchEvent(event){events.push(event.type);window[event.type]?.(event);}};
  const order=options.order||{id:'DELIVERY-TEST-001',pricingVersion:shippingRates.pricingVersion,items:[]};
  let saveFailure=Boolean(options.saveFailure),apiCalls=0;
  const context={window,document:{documentElement:{lang:options.language||'en'},getElementById:get},currentOrder:order,Event,
    money:value=>'HK$'+value,
    paymentRecoveryCopy:(zh,en)=>window.TsunI18n.locale.startsWith('zh')?zh:en,
    fetch(){apiCalls++;throw new Error('Delivery input and readiness must not make requests.');},
    updateStoredOrder(candidate){if(saveFailure)throw new Error('QuotaExceededError');saved.push(JSON.parse(JSON.stringify(candidate)));},
    renderPaymentOrder(candidate){context.syncCheckoutShipping(candidate);}};
  vm.createContext(context);vm.runInContext(source,context);
  context.syncCheckoutShipping(order);
  return {context,order,window,get,saved,events,focus,scroll,apiCalls:()=>apiCalls,
    fill(values){for(const [key,value] of Object.entries(values))get(fieldIds[key]).value=value;},
    input(key,value){get(fieldIds[key]).value=value;get(fieldIds[key]).listeners.input?.();},
    country(value){get(fieldIds.shippingDestination).value=value;get(fieldIds.shippingDestination).listeners.change();},
    pay(){return context.validateShippingBeforePayment(context.currentOrder);},
    ready(){return context.isCheckoutShippingReady(context.currentOrder);},
    invalid:()=>Object.keys(fieldIds).filter(key=>get(fieldIds[key]).getAttribute('aria-invalid')==='true'),
    error:key=>get(fieldIds[key]+'Error'),setSaveFailure:value=>{saveFailure=value;}};
}
function fillHongKong(app){app.country('HK');app.fill({shipName:'  Alex Chan  ',shipPhone:' +852 9123 4567 ',shipAddress:'  Flat 8, 88 Queen’s Road  '});}
function fillUS(app){app.country('US');app.fill({shipName:'Alex Smith',shipPhone:'+1 (415) 555-0123',shipAddress:'88 Market Street\r\nUnit 12',
  shippingCity:'San Francisco',shippingRegion:'CA',shippingPostalCode:'94105'});}
function savedOrder(destination='HK',bound=false){
  const app=setup();if(destination==='HK')fillHongKong(app);else fillUS(app);
  assert.equal(app.pay(),true);if(!bound)delete app.order.shippingPaymentStarted;
  return app.order;
}

test('an empty payment attempt marks all missing fields with persistent specific errors',()=>{
  const app=setup();assert.equal(app.pay(),false);
  assert.deepEqual(app.invalid(),['shippingDestination','shipName','shipPhone','shipAddress']);
  assert.match(app.error('shippingDestination').textContent,/Choose a delivery country/);
  assert.match(app.error('shipName').textContent,/recipient/);
  assert.match(app.error('shipPhone').textContent,/phone number/);
  assert.match(app.error('shipAddress').textContent,/full street address/);
  for(const key of app.invalid())assert.equal(app.error(key).hidden,false);
  assert.match(app.get('checkoutShippingStatus').textContent,/4 highlighted delivery fields/);
  assert.match(app.get('checkoutShippingStatus').textContent,/payment button/);
  assert.equal(app.get('checkoutShippingStatus').classList.contains('checkout-shipping-error'),true);
  assert.equal(app.focus.at(-1).id,fieldIds.shippingDestination);
  assert.equal(app.saved.length,0);assert.equal(app.order.shippingPaymentStarted,undefined);
});

test('short phone and missing street get explicit reasons together while preserving the entries',()=>{
  const app=setup();app.country('HK');app.fill({shipName:'Alex',shipPhone:'123',shipAddress:' '});assert.equal(app.pay(),false);
  assert.deepEqual(app.invalid(),['shipPhone','shipAddress']);
  assert.match(app.error('shipPhone').textContent,/at least 7 digits/);
  assert.match(app.error('shipAddress').textContent,/full street address/);
  assert.equal(app.get(fieldIds.shipPhone).value,'123');assert.equal(app.get(fieldIds.shipAddress).value,' ');
  assert.equal(app.focus.at(-1).id,fieldIds.shipPhone);
  assert.equal(app.context.hasCheckoutShipping(app.order),false);
});

test('country-specific locality requirements are visible and identify each missing field',()=>{
  for(const country of ['US','CA','AU']){
    const app=setup();fillHongKong(app);app.country(country);assert.equal(app.pay(),false);
    assert.deepEqual(app.invalid(),['shippingCity','shippingRegion','shippingPostalCode']);
    assert.equal(app.get('checkoutShippingLocality').hidden,false);
    assert.match(app.error('shippingRegion').textContent,country==='CA'?/province/:country==='AU'?/state or territory/:/state/);
    assert.equal(app.focus.at(-1).id,fieldIds.shippingCity);assert.equal(app.saved.length,0);
  }
  const gb=setup();fillHongKong(gb);gb.country('GB');gb.fill({shippingCity:'London',shippingPostalCode:'SW1A 1AA'});
  assert.equal(gb.pay(),true);assert.deepEqual(gb.invalid(),[]);assert.doesNotThrow(()=>checkoutShipping(gb.order));
});

test('changing an invalid US draft to Hong Kong clears hidden locality errors and permits direct payment',()=>{
  const app=setup();fillHongKong(app);app.country('US');assert.equal(app.pay(),false);assert.equal(app.invalid().length,3);
  app.country('HK');assert.deepEqual(app.invalid(),[]);assert.equal(app.get('checkoutShippingLocality').hidden,true);
  for(const key of ['shippingCity','shippingRegion','shippingPostalCode'])assert.equal(app.get(fieldIds[key]).required,false);
  assert.equal(app.pay(),true);assert.equal(checkoutShipping(app.order).shippingCents,0);
});

test('autofilled country without change still reveals the required locality before focusing errors',()=>{
  const app=setup();fillHongKong(app);app.get(fieldIds.shippingDestination).value='US';assert.equal(app.pay(),false);
  assert.equal(app.get('checkoutShippingLocality').hidden,false);
  assert.deepEqual(app.invalid(),['shippingCity','shippingRegion','shippingPostalCode']);
  assert.equal(app.focus.at(-1).id,fieldIds.shippingCity);
});

test('unknown country code asks for a valid selection without claiming a country cannot receive shipping',()=>{
  const app=setup();fillHongKong(app);app.country('XX');assert.equal(app.pay(),false);
  assert.deepEqual(app.invalid(),['shippingDestination']);
  assert.match(app.error('shippingDestination').textContent,/valid delivery country.*list/);
  assert.doesNotMatch(app.error('shippingDestination').textContent,/not available|cannot ship/);
  assert.equal(app.saved.length,0);
});

test('missing or invalid shipping prices block unsafe payment with a pricing error',()=>{
  for(const cents of [null,-1,12.5]){
    const shippingRates=JSON.parse(JSON.stringify(rates));shippingRates.destinations.HK.cents=cents;
    const app=setup({rates:shippingRates});fillHongKong(app);assert.equal(app.pay(),false);
    assert.deepEqual(app.invalid(),['shippingDestination']);assert.match(app.error('shippingDestination').textContent,/shipping price/);
    assert.doesNotMatch(app.error('shippingDestination').textContent,/not available|cannot ship/);
    assert.equal(app.saved.length,0);assert.equal(app.order.shippingPaymentStarted,undefined);
  }
});

test('overlength fields identify all their exact limits without saving a rejected address',()=>{
  const app=setup();fillUS(app);app.fill({shipName:'a'.repeat(121),shipPhone:'1'.repeat(41),shipAddress:'a'.repeat(281),
    shippingCity:'a'.repeat(101),shippingRegion:'a'.repeat(101),shippingPostalCode:'a'.repeat(25)});assert.equal(app.pay(),false);
  assert.deepEqual(app.invalid(),['shipName','shipPhone','shipAddress','shippingCity','shippingRegion','shippingPostalCode']);
  for(const [key,limit] of Object.entries({shipName:120,shipPhone:40,shipAddress:280,shippingCity:100,shippingRegion:100,shippingPostalCode:24})){
    assert.match(app.error(key).textContent,new RegExp(String(limit)));
  }
  assert.equal(app.saved.length,0);
});

test('readiness follows typing without saving, locking, focus movement or provider requests',()=>{
  const app=setup(),seen=[];app.window.addEventListener('tsun-shipping-updated',()=>seen.push(app.ready()));
  app.country('HK');app.input('shipName','Alex Chan');app.input('shipPhone','+852 9123 4567');app.input('shipAddress','88 Queen’s Road');
  assert.equal(seen.at(-1),true);assert.equal(app.ready(),true);assert.equal(app.context.hasCheckoutShipping(app.order),false);
  assert.equal(app.get('checkoutShipmentFields').disabled,false);assert.equal(app.get('checkoutShipment').dataset.shippingState,'ready');
  assert.equal(app.saved.length,0);assert.equal(app.focus.length,0);assert.equal(app.scroll.length,0);assert.equal(app.apiCalls(),0);
  app.input('shipPhone','123');assert.equal(seen.at(-1),false);assert.equal(app.ready(),false);
  assert.deepEqual(app.invalid(),[],'errors appear only after an explicit payment attempt');
});

test('one valid Hong Kong payment action saves the canonical current address and locks it',()=>{
  const app=setup();fillHongKong(app);assert.equal(app.pay(),true);
  assert.equal(app.context.hasCheckoutShipping(app.order),true);assert.equal(app.ready(),true);assert.equal(app.saved.length,1);
  assert.equal(app.order.shipName,'Alex Chan');assert.equal(app.order.shipPhone,'+852 9123 4567');
  assert.equal(app.order.shipAddress,'Flat 8, 88 Queen’s Road\nHong Kong');assert.equal(app.order.shippingCity,'');
  assert.equal(app.get('checkoutShipmentFields').disabled,true);assert.equal(app.order.shippingPaymentStarted,true);
  assert.match(app.get('checkoutShippingStatus').textContent,/linked to the saved delivery address/);
  assert.equal(app.get('checkoutShipment').dataset.shippingState,'locked');
  assert.equal(app.events.filter(name=>name==='tsun-payment-updated').length,1);assert.equal(checkoutShipping(app.order).shippingCents,0);
  assert.equal(app.pay(),true);assert.equal(app.saved.length,1,'retries reuse the bound address instead of saving a new binding');
});

test('one valid US payment action retains structured fields and sends a server-accepted canonical address',()=>{
  const app=setup();fillUS(app);assert.equal(app.pay(),true);
  assert.equal(app.order.shippingStreet,'88 Market Street\nUnit 12');
  assert.equal(app.order.shipAddress,'88 Market Street\nUnit 12\nSan Francisco, CA, 94105\nUnited States');
  assert.equal(app.context.hasCheckoutShipping(app.order),true);assert.equal(checkoutShipping(app.order).shippingCents,7800);
  assert.deepEqual(app.saved[0],app.order);
});

test('review permits a complete unsaved draft without an extra button, focus jump, save or payment',()=>{
  const app=setup();assert.equal(app.context.reviewCheckoutShipping(),false);assert.equal(app.invalid().length,4);
  fillHongKong(app);const focused=app.focus.length,scrolled=app.scroll.length;
  assert.equal(app.context.reviewCheckoutShipping(),true);assert.deepEqual(app.invalid(),[]);
  assert.equal(app.focus.length,focused);assert.equal(app.scroll.length,scrolled);
  assert.match(app.get('checkoutShippingStatus').textContent,/details are complete/);
  assert.equal(app.saved.length,0);assert.equal(app.order.shippingDestination,undefined);assert.equal(app.order.shippingPaymentStarted,undefined);
});

test('the first attempt on another order validates after synchronizing its own draft',()=>{
  const app=setup();fillHongKong(app);app.context.currentOrder={id:'DELIVERY-TEST-002',pricingVersion:rates.pricingVersion};
  assert.equal(app.pay(),false);assert.equal(app.invalid().length,4);assert.equal(app.focus.at(-1).id,fieldIds.shippingDestination);
  assert.equal(app.get(fieldIds.shipName).value,'');assert.equal(app.saved.length,0);
});

test('typing clears fixed errors without moving focus and preserves remaining errors through renders and language changes',()=>{
  const app=setup();app.country('HK');assert.equal(app.pay(),false);
  const focused=app.focus.length,scrolled=app.scroll.length;app.input('shipName','Alex');
  assert.deepEqual(app.invalid(),['shipPhone','shipAddress']);assert.equal(app.error('shipName').hidden,true);
  assert.equal(app.focus.length,focused);assert.equal(app.scroll.length,scrolled);
  app.context.renderPaymentOrder(app.order);assert.deepEqual(app.invalid(),['shipPhone','shipAddress']);
  assert.equal(app.get(fieldIds.shipName).value,'Alex');app.window.TsunI18n.locale='zh-Hant';app.window['tsun-language-change']();
  assert.match(app.error('shipPhone').textContent,/請填寫收件人電話/);assert.match(app.get('checkoutShippingStatus').textContent,/2 項配送資料/);
  assert.equal(app.get(fieldIds.shipName).value,'Alex');assert.equal(app.focus.length,focused);assert.equal(app.scroll.length,scrolled);
});

test('a saved address stays editable before binding and payment uses the latest draft, never the older saved values',()=>{
  const order=savedOrder('US'),original=JSON.parse(JSON.stringify(order)),app=setup({order});
  assert.equal(app.get('checkoutShipmentFields').disabled,false);assert.equal(app.ready(),true);
  app.input('shipPhone','123');app.input('shipAddress','88 Market Street, Unit 14');
  assert.equal(app.context.hasCheckoutShipping(order),true);assert.equal(app.ready(),false);assert.equal(app.pay(),false);
  assert.deepEqual(order,original);assert.deepEqual(app.invalid(),['shipPhone']);
  app.context.renderPaymentOrder(order);app.window['tsun-language-change']();
  assert.equal(app.get(fieldIds.shipAddress).value,'88 Market Street, Unit 14');assert.equal(app.get(fieldIds.shipPhone).value,'123');
  app.input('shipPhone','+1 415 555 9999');assert.equal(app.ready(),true);assert.equal(app.pay(),true);
  assert.equal(order.shippingStreet,'88 Market Street, Unit 14');assert.equal(order.shipPhone,'+1 415 555 9999');
  assert.doesNotThrow(()=>checkoutShipping(order));assert.equal(app.saved.length,1);
});

test('failed storage never mutates or locks the order and the same complete draft can retry payment directly',()=>{
  const app=setup({saveFailure:true});fillHongKong(app);const original=JSON.parse(JSON.stringify(app.order));assert.equal(app.pay(),false);
  assert.deepEqual(app.order,original);assert.equal(app.context.hasCheckoutShipping(app.order),false);
  assert.equal(app.get('checkoutShipmentFields').disabled,false);assert.equal(app.order.shippingPaymentStarted,undefined);
  assert.match(app.get('checkoutShippingStatus').textContent,/could not save.*entries are still here/s);
  assert.equal(app.get(fieldIds.shipAddress).value,'  Flat 8, 88 Queen’s Road  ');
  assert.equal(app.events.filter(name=>name==='tsun-payment-updated').length,0);
  app.context.renderPaymentOrder(app.order);assert.match(app.get('checkoutShippingStatus').textContent,/could not save/);
  app.setSaveFailure(false);assert.equal(app.pay(),true);assert.equal(app.saved.length,1);assert.equal(checkoutShipping(app.order).shippingCents,0);
});

test('failed save of an edited address retains both the previous stored address and the latest editable draft',()=>{
  const order=savedOrder(),original=JSON.parse(JSON.stringify(order)),app=setup({order,saveFailure:true});
  app.input('shipAddress','Flat 9, 88 Queen’s Road');assert.equal(app.pay(),false);assert.deepEqual(order,original);
  assert.equal(app.get('checkoutShipmentFields').disabled,false);assert.equal(app.get(fieldIds.shipAddress).value,'Flat 9, 88 Queen’s Road');
  app.context.renderPaymentOrder(order);assert.equal(app.get(fieldIds.shipAddress).value,'Flat 9, 88 Queen’s Road');
  app.setSaveFailure(false);assert.equal(app.pay(),true);assert.equal(order.shippingStreet,'Flat 9, 88 Queen’s Road');
});

test('stored canonical validity stays aligned with backend requirements without locking unbound saved addresses',()=>{
  const valid=savedOrder('US');
  for(const mutate of [order=>delete order.shippingStreet,order=>delete order.shippingCity,order=>delete order.shippingRegion,
    order=>delete order.shippingPostalCode,order=>{order.shipPhone='123';},order=>{order.shipAddress+=' wrong';},
    order=>{order.shipName=' ';},order=>{order.shippingDestination=' US ';}]){
    const broken=JSON.parse(JSON.stringify(valid));mutate(broken);const app=setup({order:broken});
    assert.equal(app.context.hasCheckoutShipping(app.order),false);assert.throws(()=>checkoutShipping(broken));
    assert.equal(app.get('checkoutShipmentFields').disabled,false);
  }
});

test('incomplete payment-bound addresses are never rewritten and give recovery guidance instead of creating another payment',()=>{
  const order=savedOrder();delete order.shippingStreet;order.airwallexSessionId='already-bound';
  const original=JSON.parse(JSON.stringify(order)),app=setup({order});
  assert.equal(app.context.hasCheckoutShipping(order),false);assert.equal(app.ready(),false);
  assert.equal(app.get('checkoutShipmentFields').disabled,true);
  assert.match(app.get('checkoutShippingStatus').textContent,/Check payment status or contact support/);
  assert.equal(app.context.reviewCheckoutShipping(),false);assert.equal(app.pay(),false);
  assert.deepEqual(order,original);assert.equal(app.saved.length,0);assert.equal(app.focus.at(-1).id,'checkoutShippingStatus');
});

test('editable destination controls the displayed shipping total even when a valid saved address has another destination',()=>{
  const order=savedOrder('US'),app=setup({order});app.country('HK');
  const shown=app.context.showShippingTotals(order,{baseSubtotal:388,decorSubtotal:0});
  assert.equal(shown,'HK$388');assert.equal(app.get('priceShippingAmount').textContent,'Free');
  assert.equal(order.shippingDestination,'US','draft changes do not rewrite persisted details before a payment action');
  assert.equal(app.get('checkoutShipmentFields').disabled,false);assert.equal(app.pay(),true);assert.equal(order.shippingDestination,'HK');
});

test('all provider/session locks survive reload and ignore attempts to change a bound address',()=>{
  for(const binding of ['shippingPaymentStarted','stripeSessionId','paypalOrderId','airwallexSessionId','paymentStatus']){
    const order=savedOrder('US');order[binding]=binding==='shippingPaymentStarted'?true:binding==='paymentStatus'?'paid':'existing-session';
    const original=JSON.parse(JSON.stringify(order)),app=setup({order});
    assert.equal(app.get('checkoutShipmentFields').disabled,true);app.country('HK');app.input('shipAddress','Changed draft');
    assert.equal(app.pay(),true);assert.deepEqual(order,original);assert.equal(app.saved.length,0);
    app.context.renderPaymentOrder(order);assert.equal(app.get(fieldIds.shippingDestination).value,'US');
    assert.equal(app.get(fieldIds.shipAddress).value,original.shippingStreet);
    assert.equal(app.context.showShippingTotals(order,{baseSubtotal:388,decorSubtotal:0}),'HK$466');
  }
});

test('legacy orders keep their previous payment flow without adding delivery requirements',()=>{
  const order={id:'LEGACY-ORDER',items:[]},app=setup({order});
  assert.equal(app.get('checkoutShipment').hidden,true);assert.equal(app.ready(),true);assert.equal(app.pay(),true);
  assert.equal(app.saved.length,0);assert.equal(order.shippingPaymentStarted,undefined);
});

test('postal and region requirements come from the destination metadata, including countries without postcodes',()=>{
  const shippingRates=JSON.parse(JSON.stringify(rates));
  shippingRates.destinations.AE={cents:5000,en:'United Arab Emirates',zh:'阿拉伯聯合酋長國',requireCity:true,requireRegion:true,requirePostal:false};
  const app=setup({rates:shippingRates});fillHongKong(app);app.country('AE');assert.equal(app.pay(),false);
  assert.deepEqual(app.invalid(),['shippingCity','shippingRegion']);assert.equal(app.get(fieldIds.shippingPostalCode).required,false);
  app.input('shippingCity','Dubai');app.input('shippingRegion','Dubai');assert.equal(app.ready(),true);assert.equal(app.pay(),true);
  assert.equal(app.order.shippingPostalCode,'');assert.match(app.order.shipAddress,/Dubai, Dubai\nUnited Arab Emirates$/);
});

test('a short nonempty local-language street is accepted without an arbitrary English character minimum',()=>{
  const app=setup();fillHongKong(app);app.country('JP');app.fill({shipAddress:'港町1番',shippingCity:'東京',shippingPostalCode:'100-0001'});
  assert.equal(app.ready(),true);assert.equal(app.pay(),true);assert.equal(app.order.shippingStreet,'港町1番');
  assert.doesNotThrow(()=>checkoutShipping(app.order));
});
