'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {PNG} = require('pngjs');
const checkout = require('../server/airwallex-checkout');
const store = require('../server/airwallex-order-store');
const locks = require('../server/payment-attempt-lock');
locks.ensurePaymentLocks=async()=>{};
locks.claimPaymentAttempt=async()=>({state:'active'});
locks.paidAttemptQuery=async()=>[];

process.env.VERCEL_ENV = 'production';
process.env.AIRWALLEX_PAYMENT_LINKS_ENABLED = 'true';
process.env.AIRWALLEX_API_KEY = 'fake-test-key';
process.env.AIRWALLEX_CLIENT_ID = 'fake-test-client';
process.env.AIRWALLEX_ACCOUNT_ID = 'acct_fake_test';
process.env.AIRWALLEX_WECHAT_H5_ENABLED = 'true';

const order = {id:'TS-TEST-MOBILE', customerEmail:'test@example.com', items:[{decorItems:{front:[],back:[]}}]};
const intentId = 'int_FAKE_012345';
const config = checkout.configuration();
const {binding} = checkout.summary(order);
const returnUrl = 'https://www.8tsun8.com/?recover=1&order_id=TS-TEST-MOBILE';
const alipayUrl = 'https://api.airwallex.com/pa/redirect/hk/fake-intent';
const wechatUrl = 'https://wx.tenpay.com/cgi-bin/mmpayweb-bin/checkmweb?prepay_id=fake';
const qrAction = {type:'render_qrcode', qrcode:'synthetic payment reference'};

let fixture;
async function walletSql(strings,...values){
  const query=strings.join('');
  if(query.includes('pg_advisory_xact_lock'))return [];
  if(query.includes('to_regclass'))return [{airwallex:'tsun_airwallex_orders'}];
  if(query.includes('CREATE TABLE IF NOT EXISTS tsun_checkout_return_attempts'))return [];
  if(query.includes('INSERT INTO tsun_checkout_return_attempts')){
   fixture.startedAt??=new Date().toISOString();
   return [{started_at:fixture.startedAt}];
  }
  assert.match(query,/UPDATE tsun_airwallex_orders SET fps_qr=/);
  fixture.stored.fps_qr = JSON.parse(values[0]);
  return [{fps_qr:fixture.stored.fps_qr}];
}
walletSql.transaction=async queries=>Promise.all(queries);
walletSql.query=async(query,values)=>{
 assert.match(query,/^SELECT 1 FROM tsun_airwallex_orders/);
 assert.deepEqual(values,[order.id,order.customerEmail,29900]);
 return [{exists:1}];
};
store.db=()=>walletSql;
store.begin = async currentOrder => ({
 s:checkout.summary(currentOrder), attempt:0, existing:fixture.stored,sql:walletSql
});
store.complete = async (_lease, link) => {fixture.stored = {payment_link_id:link.paymentLinkId};};

const {prepare,verify} = require('../server/airwallex-fps');
const endpoint = require('../server/airwallex-fps-endpoint');

function mockProvider(type, {url=alipayUrl, rejectMobile, statusAfterRejection, failMobileNetwork, confirmationOverrides} = {}){
 const intent = {
  id:intentId, status:'REQUIRES_PAYMENT_METHOD', currency:'HKD', amount:299,
  merchant_order_id:order.id, metadata:{order_binding:binding,checkout_method:'8tsun8_'+type}
 };
 fixture = {calls:[], intent};
 global.fetch = async (urlString, options={}) => {
  const path = new URL(urlString).pathname;
  if(path.endsWith('/authentication/login'))return Response.json({token:'fake-token'});
  const body = options.body && JSON.parse(options.body);
  fixture.calls.push({path,body});
  if(path.endsWith('/create')){
   assert.equal(body.amount,299);
   if(type==='fps')assert.equal(body.return_url,undefined);
   else{const u=new URL(body.return_url);assert.equal(u.origin+u.pathname+'?recover=1&order_id='+u.searchParams.get('order_id'),returnUrl);require('../server/checkout-return').verify(u.searchParams.get('checkout_token'),'airwallex',order.id);}
   intent.return_url=body.return_url;
   return Response.json(intent);
  }
  if(path.endsWith('/confirm')){
   const details = body.payment_method[type];
   assert.equal(body.payment_method.type,type);
   if(details.flow==='mobile_web'){
    if(failMobileNetwork)throw Error('Network timeout');
    if(rejectMobile){
     intent.status = statusAfterRejection || 'REQUIRES_PAYMENT_METHOD';
     return Response.json({code:'payment_method_not_enabled'},{status:rejectMobile});
    }
   }
   intent.status = 'REQUIRES_CUSTOMER_ACTION';
   intent.latest_payment_attempt = {payment_method:{type,[type]:details}};
   return Response.json({...intent,next_action:details.flow==='mobile_web'?{type:'redirect',method:'GET',url}:qrAction,...confirmationOverrides});
  }
  assert.ok(path.endsWith('/'+intent.id));
  return Response.json(intent);
 };
 return fixture;
}

for(const [type, os, url, details] of [
 ['alipaycn','android',alipayUrl,{flow:'mobile_web',os_type:'android'}],
 ['alipayhk','ios',alipayUrl,{flow:'mobile_web',os_type:'ios'}],
 ['wechatpay','ios',wechatUrl,{flow:'mobile_web'}],
 ['wechatpay','android',wechatUrl,{flow:'mobile_web'}],
]){
 test(type+' on '+os+' uses mobile redirect and rechecks the original payment on return',async()=>{
  const provider = mockProvider(type,{url});
  const first = await prepare(order,type,os,'browser');
  assert.equal(first.id,intentId);
  assert.equal(first.redirectUrl,url);
  assert.equal(first.text,undefined);
  const calls=provider.calls.filter(call=>call.path.endsWith('/confirm'));
  assert.deepEqual(calls.map(call=>call.body.payment_method[type]),[details]);
  assert.deepEqual(await prepare(order,type,os,'browser'),first);
  assert.equal(provider.calls.filter(call=>call.path.endsWith('/confirm')).length,1);
  await assert.rejects(verify(intentId,order,type),/not confirmed/);
  provider.intent.status='SUCCEEDED';
  provider.intent.latest_payment_attempt.captured_amount=299;
  assert.equal((await verify(intentId,order,type)).paid,true);
  provider.intent.latest_payment_attempt.captured_amount=1;
  await assert.rejects(verify(intentId,order,type),/captured amount/);
 });
}

test('desktop wallets and mobile FPS preserve the existing QR method',async()=>{
 for(const [type,os,flow] of [['alipayhk',undefined,'qrcode'],['wechatpay',undefined,'qrcode'],['fps','ios','webqr']]){
  const provider=mockProvider(type);
  const first=await prepare(order,type,os,'browser');
  assert.equal(first.text,qrAction.qrcode);
  assert.equal(first.redirectUrl,undefined);
  assert.deepEqual(provider.calls.find(call=>call.path.endsWith('/confirm')).body.payment_method[type],{flow});
  assert.deepEqual(await prepare(order,type,os,'browser'),first);
  assert.equal(provider.calls.filter(call=>call.path.endsWith('/confirm')).length,1);
 }
});

test('WeChat capability reads reflect deployment flags without contacting the provider',async()=>{
 const names=['VERCEL_ENV','AIRWALLEX_PAYMENT_LINKS_ENABLED','AIRWALLEX_WECHAT_H5_ENABLED','AIRWALLEX_DIRECT_WECHATPAY_ENABLED'];
 const before=Object.fromEntries(names.map(name=>[name,process.env[name]]));
 const originalFetch=global.fetch;
 let requests=0;
 global.fetch=async()=>{requests++;throw Error('Capability reads must not contact a provider');};
 try{
  for(const [environment,h5,direct,links,enabled,mobileWebEnabled] of [
   ['production',undefined,undefined,'true',true,false],
   ['production','false',undefined,'true',true,false],
   ['production','true',undefined,'true',true,true],
   ['preview','true',undefined,'true',false,false],
   ['production','true','false','true',false,false],
   ['production','true',undefined,'false',false,false]
  ]){
   for(const [name,value] of Object.entries({VERCEL_ENV:environment,AIRWALLEX_WECHAT_H5_ENABLED:h5,
    AIRWALLEX_DIRECT_WECHATPAY_ENABLED:direct,AIRWALLEX_PAYMENT_LINKS_ENABLED:links})){
    if(value===undefined)delete process.env[name];else process.env[name]=value;
   }
   const headers={};
   const response={setHeader(name,value){headers[name]=value;},status(code){this.code=code;return this;},json(body){this.body=body;}};
   await endpoint({method:'GET',query:{paymentMethod:'wechatpay'}},response);
   assert.equal(response.code,200);
   assert.deepEqual(response.body,{enabled,mobileWebEnabled});
   assert.equal(headers['Cache-Control'],'private, no-store');
  }
  assert.equal(requests,0);
 }finally{
  global.fetch=originalFetch;
  for(const [name,value] of Object.entries(before)){
   if(value===undefined)delete process.env[name];else process.env[name]=value;
  }
 }
});

test('WeChat H5 stays off by default and unapproved mobile shoppers receive QR directly',async()=>{
 const before=process.env.AIRWALLEX_WECHAT_H5_ENABLED;
 try{
  for(const setting of [undefined,'false','TRUE']){
   if(setting===undefined)delete process.env.AIRWALLEX_WECHAT_H5_ENABLED;
   else process.env.AIRWALLEX_WECHAT_H5_ENABLED=setting;
   const provider=mockProvider('wechatpay',{url:wechatUrl});
   const result=await prepare(order,'wechatpay','ios','browser');
   assert.equal(result.text,qrAction.qrcode);
   assert.equal(result.redirectUrl,undefined);
   assert.deepEqual(provider.calls.filter(call=>call.path.endsWith('/confirm')).map(call=>call.body.payment_method.wechatpay),[{flow:'qrcode'}]);
  }
 }finally{process.env.AIRWALLEX_WECHAT_H5_ENABLED=before;}
});

test('approved WeChat H5 uses an external mobile browser and keeps embedded app browsers on QR',async()=>{
 const requestIds=[];
 for(const [context,flow] of [['browser','mobile_web'],['wechat','qrcode'],['webview','qrcode']]){
  const provider=mockProvider('wechatpay',{url:wechatUrl});
  const result=await prepare(order,'wechatpay','android',context);
  const confirms=provider.calls.filter(call=>call.path.endsWith('/confirm'));
  assert.deepEqual(confirms.map(call=>call.body.payment_method.wechatpay.flow),[flow]);
  requestIds.push(confirms[0].body.request_id);
  assert.equal(Boolean(result.redirectUrl),context==='browser');
 }
 assert.notEqual(requestIds[0],requestIds[1]);
 assert.equal(requestIds[1],requestIds[2]);
});

test('WeChat rejects a mismatched confirmation before returning or storing its H5 or QR action',async()=>{
 const mismatches=[
  {id:'int_OTHER_012345'},
  {currency:'USD'},
  {amount:298},
  {merchant_order_id:'TS-OTHER'},
  {metadata:{order_binding:'wrong',checkout_method:'8tsun8_wechatpay'}},
  {metadata:{order_binding:binding,checkout_method:'8tsun8_alipayhk'}}
 ];
 for(const os of ['ios',undefined])for(const confirmationOverrides of mismatches){
  const provider=mockProvider('wechatpay',{url:wechatUrl,confirmationOverrides});
  await assert.rejects(prepare(order,'wechatpay',os,'browser'),/does not match this order/);
  assert.equal(provider.stored.fps_qr,undefined);
  assert.equal(provider.calls.filter(call=>call.path.endsWith('/confirm')).length,1);
 }
});

test('an interrupted H5 response cannot create another action when approval is later disabled',async()=>{
 const provider=mockProvider('wechatpay',{url:wechatUrl});
 await prepare(order,'wechatpay','ios','browser');
 // Simulate a process interruption after the provider accepted H5 but before
 // the website stored the action. The provider still reports an active action.
 delete provider.stored.fps_qr;
 const before=process.env.AIRWALLEX_WECHAT_H5_ENABLED;
 delete process.env.AIRWALLEX_WECHAT_H5_ENABLED;
 try{
  const result=await prepare(order,'wechatpay','ios','browser');
  assert.equal(result.pending,true);
  assert.equal(result.redirectUrl,undefined);
  assert.equal(result.text,undefined);
  assert.equal(provider.calls.filter(call=>call.path.endsWith('/confirm')).length,1);
 }finally{process.env.AIRWALLEX_WECHAT_H5_ENABLED=before;}
});

test('an old PaymentIntent cannot refresh a QR or H5 action with an expired provider return URL',async()=>{
 for(const type of ['alipayhk','wechatpay']){
  const provider=mockProvider(type,{url:type==='wechatpay'?wechatUrl:alipayUrl});
  await prepare(order,type,'ios','browser');
  provider.stored.fps_qr.expiresAt=Date.now()-1;
  provider.intent.return_url=require('../server/checkout-return').url('airwallex',order.id,'success',Date.now()-49*3600000);
  await assert.rejects(prepare(order,type,'ios','browser'),{status:409,code:'CHECKOUT_ATTEMPT_EXPIRED'});
  assert.equal(provider.calls.filter(call=>call.path.endsWith('/confirm')).length,1);
 }
});

test('a confirmed unavailable mobile flow falls back to the same order’s QR',async()=>{
 const provider=mockProvider('wechatpay',{rejectMobile:400});
 assert.equal((await prepare(order,'wechatpay','android')).text,qrAction.qrcode);
 assert.deepEqual(provider.calls.map(call=>call.path.split('/').at(-1)),['create','confirm',intentId,'confirm']);
 const confirms=provider.calls.filter(call=>call.path.endsWith('/confirm'));
 assert.notEqual(confirms[0].body.request_id,confirms[1].body.request_id);
 assert.deepEqual(confirms.map(call=>call.body.payment_method.wechatpay.flow),['mobile_web','qrcode']);
});

test('an uncertain session or network error may not trigger a second payment action',async()=>{
 for(const options of [{rejectMobile:409},{rejectMobile:400,statusAfterRejection:'REQUIRES_CUSTOMER_ACTION'},{failMobileNetwork:true}]){
  const provider=mockProvider('wechatpay',options);
  await assert.rejects(prepare(order,'wechatpay','android'));
  assert.equal(provider.calls.filter(call=>call.path.endsWith('/confirm')).length,1);
 }
});

test('reject a redirect outside the provider’s payment endpoints',async()=>{
 for(const url of ['https://api.airwallex.com.evil.example/pa/redirect/a','https://user@wx.tenpay.com/pay','https://api.airwallex.com/account/my-payment']){
  mockProvider('wechatpay',{url});
  await assert.rejects(prepare(order,'wechatpay','ios'),/valid payment action/);
 }
 assert.equal(config.mode,'live');
});

test('mobile FPS exposes a PNG with a white quiet zone for import from a phone',async()=>{
 mockProvider('fps');
 const response = {setHeader(){}, status(status){this.code=status;return this;}, json(body){this.body=body;}};
 await endpoint({method:'POST',headers:{origin:'https://www.8tsun8.com'},query:{paymentMethod:'fps'},body:{order,mobileOs:'android'}},response);
 assert.equal(response.code,200);
 assert.match(response.body.qrImage,/^data:image\/png;base64,/);
 const pixels=PNG.sync.read(Buffer.from(response.body.qrImage.split(',')[1],'base64'));
 assert.equal(pixels.width,pixels.height);
 assert.deepEqual(Array.from(pixels.data.subarray(0,4)),[255,255,255,255]);
 assert.deepEqual(Array.from(pixels.data.subarray((20*pixels.width+20)*4,(20*pixels.width+21)*4)),[0,0,0,255]);
});
