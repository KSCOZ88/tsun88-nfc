'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
const src = readFileSync(join(__dirname,'../scripts/mobile-draft.js'),'utf8');
function fixture(overrides={}){
  const listeners = {}, observers = {}, key='8tsun8.design.v1';
  let value=null;
  const context={
    location:{pathname:'/'}, MERCHANT_ORDER_MODE:false, PROFILE_PREVIEW_MODE:false,
    RESUME_AIRWALLEX_ON_STARTUP:false, RESUME_STRIPE_ON_STARTUP:false, AIRWALLEX_TEST_CHECKOUT:false,
    CUSTOMIZE_STEPS:['name','face','base','decor-back'], INCLUDED_BACK_CHARMS_VERSION:2,
    baseVariants:{green1:{}}, nfcEditingPaidOrder:false, directTagDesign:false, portraitChosen:true,
    cartDesigns:[],currentCartIndex:-1,decorSeq:3,pages:[],currentOrder:{id:'A',orderToken:'private'},
    state:{petName:'LUCKY',designVersion:2,baseVariant:'green1',decorItems:{front:[],back:[]},
      selectedBreedKey:'native-medium',nfcProfile:{breed:'Chinese Village Dog',diet:'Chicken'},
      shipName:'private',shipAddress:'private',customerEmail:'private',shippingDestination:'private'},
    captureTagDesign:()=>context.state,currentBuilderTab:()=>'base',
    checkoutShippingLocked:o=>o?.paymentStatus==='paid'||o?.stripeSessionId,
    loadOrders:()=>[context.currentOrder],
    localStorage:{
      getItem:k=>k===key?value:null, setItem:(k,v)=>{if(k===key)value=v;},
      removeItem:k=>{if(k===key)value=null;}
    },
    window:{addEventListener:(e,cb)=>{listeners[e]=cb;}, requestIdleCallback:cb=>{listeners.idle=cb;}},
    document:{querySelector:()=>({id:'customize'}),addEventListener(){},
      getElementById:id=>({id,addEventListener(){},classList:{contains:()=>true}})},
    MutationObserver:class {constructor(cb){this.cb=cb;} observe(el){observers[el.id]=this.cb;}},
    setTimeout,clearTimeout,...overrides
  };
  vm.runInNewContext(src,context);
  return {listeners,observers,context,read:()=>JSON.parse(value),write:o=>{value=JSON.stringify(o);}};
}
test('unfinished designs retain editor fields but exclude shipping, email, payment data',()=>{
  const {listeners,read}=fixture();
  listeners.pagehide();
  const d=read();
  assert.equal(d.step,'base');
  assert.equal(d.items[0].petName,'LUCKY');
  assert.equal(d.items[0].nfcProfile.diet,'Chicken');
  assert.equal(d.items[0].selectedBreedKey,'native-medium');
  assert.equal(JSON.stringify(d).includes('private'),false);
  assert.ok(d.expires>Date.now() && d.expires<=Date.now()+86400000);
});
test('expired, paid and provider-locked drafts are not eligible for a fresh checkout',()=>{
  for(const reason of ['expired','paid','locked']){
    const {listeners,observers,read,context,write}=fixture();
    listeners.pagehide();
    if(reason==='expired')write({...read(),expires:Date.now()-1});
    if(reason==='paid')context.currentOrder.paymentStatus='paid';
    if(reason==='locked')context.currentOrder.stripeSessionId='pending';
    if(reason==='paid')observers.orderSuccess();else listeners.idle();
    assert.equal(read(),null);
  }
});
test('payment returns and preview pages do not save drafts',()=>{
  for(const options of [{MERCHANT_ORDER_MODE:true},{PROFILE_PREVIEW_MODE:true},{RESUME_STRIPE_ON_STARTUP:true},
    {RESUME_AIRWALLEX_ON_STARTUP:true},{location:{pathname:'/nfc-preview.html'}}]){
    assert.equal(fixture(options).listeners.pagehide,undefined);
  }
});
test('storage failures do not stop the editor',()=>{
  const {listeners}=fixture({localStorage:{setItem(){throw Error('full');}}});
  assert.doesNotThrow(()=>listeners.pagehide());
});
