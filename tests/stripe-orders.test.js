'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const stripe=require('../server/stripe-orders');
test('Stripe HKD total matches current 8TSUN8 published pricing',()=>{
 const order={items:[{decorItems:{front:[{},{}],back:[{}]}},{decorItems:{front:[{}],back:[]}}]};
 assert.deepEqual(stripe.pricing(order),{itemCount:2,decorCount:4,totalCents:61000});
});
test('Stripe Checkout locale follows the selected storefront language',()=>{
 assert.equal(stripe.checkoutLocale('zh-Hant'),'zh-HK');
 assert.equal(stripe.checkoutLocale('zh-HK'),'zh-HK');
 assert.equal(stripe.checkoutLocale('en'),'en');
 assert.equal(stripe.checkoutLocale(undefined),'en');
});

test('Stripe pricing rejects empty and excessive orders',()=>{
 assert.throws(()=>stripe.pricing({items:[]}),/订单数量无效/);
 assert.throws(()=>stripe.pricing({items:Array.from({length:21},()=>({}))}),/订单数量无效/);
});

test('order emails follow the saved checkout language',()=>{
 const {render,renderMerchant}=require('../server/email-template');
 const base={id:'TEST-ORDER',items:[{petName:'Lucky',decorItems:{front:[],back:[]},baseLabel:'Classic'}],customerEmail:'customer@example.com',payMethod:'Stripe',paidAmountCents:29900,shipName:'Alex',shipPhone:'12345678',shipAddress:'Hong Kong'};
 const zh=render({...base,language:'zh-Hant'},'payment_received',[]);
 assert.match(zh.html,/付款成功/);
 assert.match(zh.html,/實付金額/);
 assert.match(renderMerchant({...base,language:'zh-Hant'}).html,/客戶電郵/);
 const en=render({...base,language:'en'},'payment_received',[]);
 assert.match(en.html,/Payment received/);
 assert.match(en.html,/Total paid/);
 assert.match(renderMerchant({...base,language:'en'}).html,/Customer email/);
});

test('Stripe-specific checkout methods are allowlisted, not arbitrary payment identifiers',()=>{
 assert.equal(stripe.checkoutPaymentMethod('card'),'card');
 assert.equal(stripe.checkoutPaymentMethod('alipay'),'alipay');
 assert.equal(stripe.checkoutPaymentMethod('wechat_pay'),'wechat_pay');
 for(const invalid of ['',null,'paypal','apple_pay','google_pay','alipayhk','wechatpayhk','card;anything'])assert.throws(()=>stripe.checkoutPaymentMethod(invalid),/不支持所选/);
});

test('Stripe key diagnostic only classifies configuration, never exposes the secret',()=>{
 assert.equal(stripe.keyState(''),'missing');
 assert.equal(stripe.keyState('pk_live_example'),'publishable');
 assert.equal(stripe.keyState('sk_test_example'),'test');
 assert.equal(stripe.keyState('sk_live_example'),'live');
 assert.equal(stripe.keyState('rk_live_example'),'live');
 assert.equal(stripe.keyState('unexpected-key'),'invalid');
});
test('Preview cannot initiate live checkout even when the Stripe secret is live',()=>{
 const env=process.env.VERCEL_ENV;
 const key=process.env.STRIPE_SECRET_KEY;
 try{
  process.env.VERCEL_ENV='preview';
  process.env.STRIPE_SECRET_KEY='sk_live_example';
  assert.throws(()=>stripe.assertCheckoutEnvironment(),error=>error.code==='PREVIEW_PAYMENT_DISABLED'&&error.status===403);
 }finally{
  if(env===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=env;
  if(key===undefined)delete process.env.STRIPE_SECRET_KEY;else process.env.STRIPE_SECRET_KEY=key;
 }
});

test('Stripe checkout return uses an order-specific browser Back URL and explicit method switch',()=>{
 const {readFileSync}=require('node:fs');
 const html=readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 assert.match(html,/function handleCheckoutResume\(\)/);
 assert.match(html,/history\.replaceState\([^\n]*checkout_resume/);
 assert.match(html,/switchPaymentMethod:switchingStripeMethod/);
 assert.match(html,/stripeSessionRetired=false/);
});
test('Stripe backend expires the prior session before making another payable link',()=>{
 const {readFileSync}=require('node:fs');
 const store=readFileSync(require('node:path').join(__dirname,'../server/stripe-order-store.js'),'utf8');
 assert.match(store,/previous\.status==='open'/);
 assert.match(store,/expireStripeSession\(existing\.stripe_session_id\)/);
 assert.match(store,/previous\.status!=='expired'/);
 assert.match(store,/checkout_attempt=checkout_attempt\+1/);
 assert.match(store,/existing\.status==='paid'/);
});

test('Stripe cancellation survives the legacy Home-first startup and BFCache pageshow',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 assert.match(html,/const RESUME_STRIPE_ON_STARTUP=/);
 assert.match(html,/params\.get\('stripe_return'\)\)/);
 assert.match(html,/params\.has\('checkout_resume'\)/);
 assert.match(html,/const paymentCheckoutVisible=/);
 assert.match(html,/!RESUME_STRIPE_ON_STARTUP&&!paymentCheckoutVisible\(\)\)go\('home'\)/);
 assert.match(html,/event\.persisted[^\n]*!RESUME_STRIPE_ON_STARTUP&&!paymentCheckoutVisible\(\)\)go\('home'\)/);
});

test('Payment switch reuses original stored design instead of trusting rehydrated cart serialization',()=>{
 const {readFileSync}=require('node:fs'),{join}=require('node:path');
 const store=readFileSync(join(__dirname,'../server/stripe-order-store.js'),'utf8');
 const service=readFileSync(join(__dirname,'../server/stripe-orders.js'),'utf8');
 assert.match(store,/const canonicalChanged=existing\.order_binding!==b/);
 assert.match(store,/order\.stripeSessionId!==existing\.stripe_session_id/);
 assert.match(store,/order=safeOrder;previews=saved\.previews/);
 assert.match(store,/previous\.status==='open'/);
 assert.match(store,/expireStripeSession\(existing\.stripe_session_id\)/);
 assert.match(service,/order=lease\.order;[\s\S]*?if\(lease\.existing\)/);
});
test('Stripe Back and cancellation restore saved email state before rendering checkout',()=>{
 const {readFileSync}=require('node:fs'),{join}=require('node:path');
 const html=readFileSync(join(__dirname,'../index.html'),'utf8');
 const occurrences=html.split('if(order.customerEmail)state.customerEmail=order.customerEmail').length-1;
 assert.ok(occurrences>=2,'both Stripe return and browser Back must restore email');
});

test('Checkout stays in HKD and disables local currency conversion',()=>{
 const {readFileSync}=require('node:fs'),{join}=require('node:path');
 const src=readFileSync(join(__dirname,'../server/stripe-orders.js'),'utf8');
 assert.match(src,/form\.set\('adaptive_pricing\[enabled\]','false'\)/);
 assert.match(src,/form\.set\('line_items\[0\]\[price_data\]\[currency\]','hkd'\)/);
 assert.match(src,/form\.set\('line_items\[1\]\[price_data\]\[currency\]','hkd'\)/);
 assert.match(src,/String\(session\.currency\)\.toLowerCase\(\)!=='hkd'/);
});

test('custom wallet Checkout binds the signed return, order email and HKD price; hosted cards keep their URL',async t=>{
 const store=require('../server/stripe-order-store');
 const key=process.env.STRIPE_SECRET_KEY,pk=process.env.STRIPE_PUBLISHABLE_KEY;
 const env=process.env.VERCEL_ENV;
 process.env.STRIPE_SECRET_KEY='sk_live_example';process.env.STRIPE_PUBLISHABLE_KEY='pk_live_example';process.env.VERCEL_ENV='production';
 t.after(()=>{for(const [name,value] of Object.entries({STRIPE_SECRET_KEY:key,STRIPE_PUBLISHABLE_KEY:pk,VERCEL_ENV:env})){
  if(value===undefined)delete process.env[name];else process.env[name]=value;
 }});
 const order={id:'test-wallet',customerEmail:'shopper@example.com',items:[{decorItems:{front:[{}],back:[]}}]};
 let form,session,previous;
 const sql=async()=>[];
 t.mock.method(store,'db',()=>sql);
 const locks=require('../server/payment-attempt-lock');
 t.mock.method(locks,'assertPaymentProviderAvailable',async()=>({available:true}));
 t.mock.method(locks,'claimPaymentAttempt',async()=>({state:'active'}));
 const startedAt=Date.now();t.mock.method(require('../server/checkout-return'),'startAttempt',async()=>startedAt);
 t.mock.method(store,'begin',async order=>({order,sql,fresh:true,attempt:1,...previous}));
 t.mock.method(store,'complete',async()=>{});
 t.mock.method(global,'fetch',async(url,opt)=>{
  if(url.includes('payment_method_domains?'))return Response.json({data:[{domain_name:'www.8tsun8.com',enabled:true,apple_pay:{status:'active'},google_pay:{status:'active'}}]});
  form=opt.body;
  const custom=form.get('ui_mode')==='custom';
  if(custom)assert.equal(opt.headers['Stripe-Version'],'2025-09-30.clover');
  session={id:'cs_live_unit',client_reference_id:order.id,url:custom?null:'https://checkout.stripe.com/test',
   client_secret:custom?'mock_browser_session_secret':null};
  return Response.json(session);
 });
 const args=[{origin:'https://www.8tsun8.com'},order,[],'zh-Hant','express_card'];
 const res=await stripe.createSession(...args);
 assert.deepEqual(res.walletDomain,{applePay:'active',googlePay:'active'});
 assert.equal(form.get('payment_method_types[0]'),'card');assert.equal(form.get('locale'),'zh-HK');
 assert.equal(form.get('line_items[0][price_data][currency]'),'hkd');assert.equal(res.totalCents,30200);
 assert.ok(!form.has('success_url')&&!form.has('cancel_url'));
 assert.ok(form.get('return_url').includes('checkout_token='));
 assert.ok(res.returnUrl.endsWith('session_id=cs_live_unit'));assert.equal(res.clientSecret,session.client_secret);
 const paid={...session,payment_status:'paid',amount_total:30200,currency:'hkd',
  customer_details:{email:'wallet-payer@example.com'},metadata:{order_id:order.id,item_count:'1',decor_count:'1',
   wallet_order_email_hash:form.get('metadata[wallet_order_email_hash]')}};
 assert.equal(stripe.verifyPaidSession(paid,order).totalCents,30200);
 assert.throws(()=>stripe.verifyPaidSession(paid,{...order,customerEmail:'other@example.com'}));
 previous={existing:{stripe_session_id:session.id},session};assert.deepEqual(await stripe.createSession(...args),res);
 previous=undefined;
 const hosted=await stripe.createSession({},order);
 assert.ok(form.has('success_url')&&form.has('cancel_url'));assert.ok(!hosted.clientSecret);
 assert.equal(hosted.url,session.url);
 delete process.env.STRIPE_PUBLISHABLE_KEY;
 assert.equal(stripe.walletConfig().publishableKey,null);await assert.rejects(()=>stripe.createSession(...args),{status:503});
 assert.ok((await stripe.createSession({},order)).url);
});

test('native Apple Pay and Google Pay confirm once on the selected wallet and recover through the signed return',async()=>{
 const {mountWallet}=await import('../assets/tsun-express-wallet.mjs');
 for(const [option,eventType] of [['applePay','apple_pay'],['googlePay','google_pay']]){
  const events={},session={clientSecret:'test',totalCents:29900,returnUrl:'https://www.8tsun8.com/?stripe_return=success'};
  let ready=0,verified,submitted=0,alive=true,failed=0,unavailable=0,destroyed=false;
  const checkout={createExpressCheckoutElement(options){
   assert.equal(options.paymentMethods[option],'always');
   assert.equal(options.paymentMethods[option==='applePay'?'googlePay':'applePay'],'never');
   return {on:(type,fn)=>events[type]=fn,mount(){},destroy(){destroyed=true;}};
  },on(){},loadActions:async()=>({type:'success',actions:{getSession:()=>({currency:'hkd',total:{total:{amount:'HK$299.00',minorUnitsAmount:29900}}}),confirm:async({expressCheckoutConfirmEvent})=>{
   assert.equal(expressCheckoutConfirmEvent.expressPaymentType,eventType);submitted++;return {type:'success'};
  }}})};
  const dispose=mountWallet({initCheckout:()=>checkout},session,option,{},{
   total(amount){assert.equal(amount,'HK$299.00');},ready(){ready++;},unavailable(reason){assert.equal(reason,'unavailable');unavailable++;},busy(){},current:()=>alive,verify(url){verified=url;}
  });
  events.ready({availablePaymentMethods:{[option]:true}});await Promise.resolve();
  assert.equal(ready,1);
  await events.confirm({expressPaymentType:eventType,paymentFailed(){failed++;}});
  assert.equal(verified,session.returnUrl);assert.equal(submitted,1);assert.equal(failed,0);
  alive=false;await events.confirm({expressPaymentType:eventType,paymentFailed(){failed++;}});
  assert.equal(failed,0);assert.equal(submitted,1);
  events.ready({availablePaymentMethods:null});assert.equal(unavailable,0);
  dispose();assert.ok(destroyed);
 }
});
