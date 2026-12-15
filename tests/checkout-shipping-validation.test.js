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
      reportValidity(){throw new Error('Persistent delivery validation must not silently stop at native reportValidity.');}};
  }
  const ids=['tsun-shipping-rates','checkoutShipment','checkoutShipmentFields','checkoutShippingStatus','checkoutConfirmShipping','checkoutEditShipping',
    'checkoutShippingLocality','customerEmail','checkout','priceShippingLine','checkoutFinalTotal','priceShippingAmount','checkoutDesktopAmounts',
    'checkoutDesktopSubtotal','checkoutDesktopShipping',...Object.values(fieldIds),...Object.values(fieldIds).map(id=>id+'Error')];
  for(const id of ids)elements.set(id,element(id));
  const get=id=>elements.get(id);
  get('tsun-shipping-rates').textContent=JSON.stringify(rates);
  get('checkoutShippingDestination').options=['',...Object.keys(rates.destinations)].map(value=>({value,textContent:''}));
  get('checkout').classList.add('active');
  const window={TsunI18n:{locale:options.language||'en'},matchMedia:()=>({matches:true}),
    addEventListener(name,handler){window[name]=handler;},dispatchEvent(event){events.push(event.type);}};
  const order=options.order||{id:'DELIVERY-TEST-001',pricingVersion:rates.pricingVersion,items:[]};
  let saveFailure=Boolean(options.saveFailure);
  const context={window,document:{documentElement:{lang:options.language||'en'},getElementById:get},currentOrder:order,Event,
    money:value=>'HK$'+value,
    paymentRecoveryCopy:(zh,en)=>window.TsunI18n.locale.startsWith('zh')?zh:en,
    updateStoredOrder(candidate){if(saveFailure)throw new Error('QuotaExceededError');saved.push(JSON.parse(JSON.stringify(candidate)));},
    renderPaymentOrder(candidate){context.syncCheckoutShipping(candidate);}};
  vm.createContext(context);vm.runInContext(source,context);
  context.syncCheckoutShipping(order);
  const app={context,order,window,get,saved,events,focus,scroll,
    fill(values){for(const [key,value] of Object.entries(values))get(fieldIds[key]).value=value;},
    input(key,value){get(fieldIds[key]).value=value;get(fieldIds[key]).listeners.input?.();},
    country(value){get(fieldIds.shippingDestination).value=value;get(fieldIds.shippingDestination).listeners.change();},
    confirm(){get('checkoutConfirmShipping').listeners.click();},edit(){get('checkoutEditShipping').listeners.click();},
    invalid:()=>Object.keys(fieldIds).filter(key=>get(fieldIds[key]).getAttribute('aria-invalid')==='true'),
    error:key=>get(fieldIds[key]+'Error'),setSaveFailure:value=>{saveFailure=value;}};
  return app;
}
function fillHongKong(app){app.country('HK');app.fill({shipName:'  Alex Chan  ',shipPhone:' +852 9123 4567 ',shipAddress:'  Flat 8, 88 Queen’s Road  '});}
function fillUS(app){app.country('US');app.fill({shipName:'Alex Smith',shipPhone:'+1 (415) 555-0123',shipAddress:'88 Market Street\r\nUnit 12',
  shippingCity:'San Francisco',shippingRegion:'CA',shippingPostalCode:'94105'});}
function confirmedOrder(destination='HK'){
  const app=setup();if(destination==='HK')fillHongKong(app);else fillUS(app);app.confirm();return app.order;
}

test('empty confirmation stays actionable and marks every missing visible field with a specific error',()=>{
  const app=setup();
  assert.equal(app.get('checkoutConfirmShipping').disabled,false);
  app.confirm();
  assert.deepEqual(app.invalid(),['shippingDestination','shipName','shipPhone','shipAddress']);
  assert.match(app.error('shippingDestination').textContent,/Choose a delivery country/);
  assert.match(app.error('shipName').textContent,/recipient/);
  assert.match(app.error('shipPhone').textContent,/phone number/);
  assert.match(app.error('shipAddress').textContent,/full street address/);
  for(const key of app.invalid())assert.equal(app.error(key).hidden,false);
  assert.match(app.get('checkoutShippingStatus').textContent,/4 highlighted delivery fields/);
  assert.equal(app.get('checkoutShippingStatus').classList.contains('checkout-shipping-error'),true);
  assert.equal(app.focus.at(-1).id,'checkoutShippingDestination');
  assert.equal(app.saved.length,0);
});

test('short phone and address get explicit reasons together, preserving every entered value',()=>{
  const app=setup();app.country('HK');app.fill({shipName:'Alex',shipPhone:'123',shipAddress:'Room 8'});app.confirm();
  assert.deepEqual(app.invalid(),['shipPhone','shipAddress']);
  assert.match(app.error('shipPhone').textContent,/at least 7 digits/);
  assert.match(app.error('shipAddress').textContent,/minimum 8 characters/);
  assert.equal(app.get(fieldIds.shipPhone).value,'123');
  assert.equal(app.get(fieldIds.shipAddress).value,'Room 8');
  assert.equal(app.focus.at(-1).id,fieldIds.shipPhone);
  assert.equal(app.context.hasCheckoutShipping(app.order),false);
});

test('international locality requirements are visible, field-specific, and country-sensitive',()=>{
  for(const country of ['US','CA','AU']){
    const app=setup();fillHongKong(app);app.country(country);app.confirm();
    assert.deepEqual(app.invalid(),['shippingCity','shippingRegion','shippingPostalCode']);
    assert.equal(app.get('checkoutShippingLocality').hidden,false);
    assert.match(app.error('shippingRegion').textContent,country==='CA'?/province/:country==='AU'?/state or territory/:/state/);
    assert.equal(app.focus.at(-1).id,fieldIds.shippingCity);
    assert.equal(app.saved.length,0);
  }
  const gb=setup();fillHongKong(gb);gb.country('GB');gb.fill({shippingCity:'London',shippingPostalCode:'SW1A 1AA'});gb.confirm();
  assert.deepEqual(gb.invalid(),[]);
  assert.doesNotThrow(()=>checkoutShipping(gb.order));
});

test('switching an invalid US address to Hong Kong clears hidden locality errors and can confirm',()=>{
  const app=setup();fillHongKong(app);app.country('US');app.confirm();
  assert.equal(app.invalid().length,3);
  app.country('HK');
  assert.deepEqual(app.invalid(),[]);
  assert.equal(app.get('checkoutShippingLocality').hidden,true);
  for(const key of ['shippingCity','shippingRegion','shippingPostalCode'])assert.equal(app.get(fieldIds[key]).required,false);
  app.confirm();
  assert.equal(app.context.hasCheckoutShipping(app.order),true);
  assert.equal(checkoutShipping(app.order).shippingCents,0);
});

test('autofilled country without a change event still reveals and validates its required locality',()=>{
  const app=setup();fillHongKong(app);app.get(fieldIds.shippingDestination).value='US';app.confirm();
  assert.equal(app.get('checkoutShippingLocality').hidden,false);
  assert.deepEqual(app.invalid(),['shippingCity','shippingRegion','shippingPostalCode']);
  assert.equal(app.focus.at(-1).id,fieldIds.shippingCity);
});

test('unsupported shipping destination explains the quote requirement instead of a disabled no-op',()=>{
  const app=setup();fillHongKong(app);app.country('CN');
  assert.equal(app.get('checkoutConfirmShipping').disabled,false);
  app.confirm();
  assert.deepEqual(app.invalid(),['shippingDestination']);
  assert.match(app.error('shippingDestination').textContent,/Contact us.*shipping cost/);
  assert.equal(app.saved.length,0);
  assert.equal(app.context.hasCheckoutShipping(app.order),false);
});

test('overlength fields identify their exact limits without saving a rejected address',()=>{
  const app=setup();fillUS(app);app.fill({shipName:'a'.repeat(121),shipPhone:'1'.repeat(41),shipAddress:'a'.repeat(281),
    shippingCity:'a'.repeat(101),shippingRegion:'a'.repeat(101),shippingPostalCode:'a'.repeat(25)});app.confirm();
  assert.deepEqual(app.invalid(),['shipName','shipPhone','shipAddress','shippingCity','shippingRegion','shippingPostalCode']);
  for(const [key,limit] of Object.entries({shipName:120,shipPhone:40,shipAddress:280,shippingCity:100,shippingRegion:100,shippingPostalCode:24})){
    assert.match(app.error(key).textContent,new RegExp(String(limit)));
  }
  assert.equal(app.saved.length,0);
});

test('valid Hong Kong confirmation persists once, unlocks payment, and matches the backend canonical address',()=>{
  const app=setup();fillHongKong(app);app.confirm();
  assert.equal(app.context.hasCheckoutShipping(app.order),true);
  assert.equal(app.saved.length,1);
  assert.equal(app.order.shipName,'Alex Chan');
  assert.equal(app.order.shipPhone,'+852 9123 4567');
  assert.equal(app.order.shipAddress,'Flat 8, 88 Queen’s Road\nHong Kong');
  assert.equal(app.order.shippingCity,'');
  assert.equal(app.get('checkoutShipmentFields').disabled,true);
  assert.equal(app.get('checkoutConfirmShipping').hidden,true);
  assert.match(app.get('checkoutShippingStatus').textContent,/You can now pay/);
  assert.equal(app.get('checkoutShipment').dataset.shippingState,'confirmed');
  assert.equal(app.events.filter(name=>name==='tsun-payment-updated').length,1);
  assert.equal(checkoutShipping(app.order).shippingCents,0);
  app.confirm();assert.equal(app.saved.length,1,'repeated clicks cannot save another confirmation or payment');
});

test('valid US confirmation retains structured fields and produces the server-accepted full address',()=>{
  const app=setup();fillUS(app);app.confirm();
  assert.equal(app.order.shippingStreet,'88 Market Street\nUnit 12');
  assert.equal(app.order.shipAddress,'88 Market Street\nUnit 12\nSan Francisco, CA, 94105\nUnited States');
  assert.equal(app.context.hasCheckoutShipping(app.order),true);
  assert.equal(checkoutShipping(app.order).shippingCents,7800);
  assert.deepEqual(app.saved[0],app.order);
});

test('payment review marks invalid fields, while a valid unconfirmed draft focuses the real confirm button',()=>{
  const app=setup();assert.equal(app.context.reviewCheckoutShipping(),false);
  assert.equal(app.invalid().length,4);
  fillHongKong(app);
  assert.equal(app.context.reviewCheckoutShipping(),false);
  assert.equal(app.focus.at(-1).id,'checkoutConfirmShipping');
  assert.match(app.get('checkoutShippingStatus').textContent,/details are complete/);
  assert.equal(app.saved.length,0);
  assert.equal(app.order.shippingDestination,undefined);
  assert.equal(app.order.shippingPaymentStarted,undefined);
});

test('first review of another order validates after syncing its draft instead of resetting attempted validation',()=>{
  const app=setup();app.context.currentOrder={id:'DELIVERY-TEST-002',pricingVersion:rates.pricingVersion};
  assert.equal(app.context.reviewCheckoutShipping(),false);
  assert.equal(app.invalid().length,4);
  assert.equal(app.focus.at(-1).id,fieldIds.shippingDestination);
});

test('typing clears resolved errors without moving focus, and rerenders/language changes preserve the draft',()=>{
  const app=setup();app.country('HK');app.confirm();
  const focused=app.focus.length,scrolled=app.scroll.length;
  app.input('shipName','Alex');
  assert.deepEqual(app.invalid(),['shipPhone','shipAddress']);
  assert.equal(app.error('shipName').hidden,true);
  assert.equal(app.focus.length,focused);assert.equal(app.scroll.length,scrolled);
  app.context.renderPaymentOrder(app.order);
  assert.deepEqual(app.invalid(),['shipPhone','shipAddress']);
  assert.equal(app.get(fieldIds.shipName).value,'Alex');
  app.window.TsunI18n.locale='zh-Hant';app.window['tsun-language-change']();
  assert.match(app.error('shipPhone').textContent,/請填寫收件人電話/);
  assert.match(app.get('checkoutShippingStatus').textContent,/2 項配送資料/);
  assert.equal(app.get(fieldIds.shipName).value,'Alex');
  assert.equal(app.focus.length,focused);assert.equal(app.scroll.length,scrolled);
});

test('edit and reconfirm keep the entered address and selected country',()=>{
  const app=setup();fillUS(app);app.confirm();app.edit();
  assert.equal(app.context.hasCheckoutShipping(app.order),false);
  assert.equal(app.get('checkoutShipmentFields').disabled,false);
  assert.equal(app.get(fieldIds.shippingDestination).value,'US');
  assert.equal(app.get(fieldIds.shipAddress).value,'88 Market Street\nUnit 12');
  assert.equal(app.get(fieldIds.shippingCity).value,'San Francisco');
  app.input('shipAddress','88 Market Street, Unit 14');app.confirm();
  assert.equal(app.context.hasCheckoutShipping(app.order),true);
  assert.equal(app.order.shippingStreet,'88 Market Street, Unit 14');
  assert.doesNotThrow(()=>checkoutShipping(app.order));
});

test('failed storage never leaves a falsely confirmed order and the same draft can retry',()=>{
  const app=setup({saveFailure:true});fillHongKong(app);const original=JSON.parse(JSON.stringify(app.order));app.confirm();
  assert.deepEqual(app.order,original);
  assert.equal(app.context.hasCheckoutShipping(app.order),false);
  assert.equal(app.get('checkoutShipmentFields').disabled,false);
  assert.equal(app.get('checkoutConfirmShipping').hidden,false);
  assert.match(app.get('checkoutShippingStatus').textContent,/could not save.*entries are still here/s);
  assert.equal(app.get(fieldIds.shipAddress).value,'  Flat 8, 88 Queen’s Road  ');
  assert.equal(app.events.length,0);
  app.context.renderPaymentOrder(app.order);
  assert.match(app.get('checkoutShippingStatus').textContent,/could not save/);
  app.setSaveFailure(false);app.confirm();
  assert.equal(app.context.hasCheckoutShipping(app.order),true);
  assert.equal(app.saved.length,1);
  assert.equal(checkoutShipping(app.order).shippingCents,0);
});

test('failed storage while editing retains the confirmed address until editing can be saved',()=>{
  const app=setup();fillHongKong(app);app.confirm();const original=JSON.parse(JSON.stringify(app.order));app.setSaveFailure(true);app.edit();
  assert.deepEqual(app.order,original);
  assert.equal(app.context.hasCheckoutShipping(app.order),true);
  assert.equal(app.get('checkoutShipmentFields').disabled,true);
  assert.match(app.get('checkoutShippingStatus').textContent,/confirmed address is unchanged/);
  app.setSaveFailure(false);app.edit();
  assert.equal(app.context.hasCheckoutShipping(app.order),false);
  assert.equal(app.get('checkoutShipmentFields').disabled,false);
  assert.equal(app.get(fieldIds.shipAddress).value,original.shippingStreet);
});

test('stored delivery details must match the backend structured requirements and canonical address',()=>{
  const valid=confirmedOrder('US');
  for(const mutate of [order=>delete order.shippingStreet,order=>delete order.shippingCity,order=>delete order.shippingRegion,
    order=>delete order.shippingPostalCode,order=>{order.shipPhone='123';},order=>{order.shipAddress+=' wrong';},
    order=>{order.shipName=' ';},order=>{order.shippingDestination=' US ';}]){
    const broken=JSON.parse(JSON.stringify(valid));mutate(broken);const app=setup({order:broken});
    assert.equal(app.context.hasCheckoutShipping(app.order),false);
    assert.throws(()=>checkoutShipping(broken));
    assert.equal(app.get('checkoutShipmentFields').disabled,false);
  }
});

test('incomplete payment-bound addresses remain unchanged and give recovery guidance without a new payment',()=>{
  const order=confirmedOrder();delete order.shippingStreet;order.airwallexSessionId='already-bound';
  const original=JSON.parse(JSON.stringify(order));const app=setup({order});
  assert.equal(app.context.hasCheckoutShipping(order),false);
  assert.equal(app.get('checkoutShipmentFields').disabled,true);
  assert.equal(app.get('checkoutConfirmShipping').hidden,true);
  assert.match(app.get('checkoutShippingStatus').textContent,/Check payment status or contact support/);
  app.context.reviewCheckoutShipping();app.confirm();app.edit();
  assert.deepEqual(order,original);assert.equal(app.saved.length,0);
  assert.equal(app.focus.at(-1).id,'checkoutShippingStatus');
});

test('editable destination controls displayed shipping even when incomplete stored details have another destination',()=>{
  const order=confirmedOrder('US');delete order.shippingCity;const app=setup({order});app.country('HK');
  const shown=app.context.showShippingTotals(order,{baseSubtotal:388,decorSubtotal:0});
  assert.equal(shown,'HK$388');
  assert.equal(app.get('priceShippingAmount').textContent,'Free');
  assert.equal(order.shippingDestination,'US','draft changes do not rewrite stored delivery details before confirmation');
});

test('provider guard directs invalid delivery to its field errors and locks only a confirmed address',()=>{
  const app=setup();assert.equal(app.context.validateShippingBeforePayment(app.order),false);
  assert.equal(app.order.shippingPaymentStarted,undefined);
  assert.equal(app.invalid().length,4);
  fillHongKong(app);app.confirm();
  assert.equal(app.context.validateShippingBeforePayment(app.order),true);
  assert.equal(app.order.shippingPaymentStarted,true);
  assert.equal(app.get('checkoutEditShipping').hidden,true);
});
