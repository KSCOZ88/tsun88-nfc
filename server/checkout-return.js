'use strict';

const {createHmac,timingSafeEqual}=require('node:crypto');
const providers=new Set(['airwallex','stripe','paypal']);
const lifetime=48*60*60*1000;
const fail=()=>Object.assign(new Error('The checkout return link is invalid or has expired.'),{status:401});
function secret(provider){
 const live=process.env.VERCEL_ENV==='production';
 const names={airwallex:live?'AIRWALLEX_API_KEY':'AIRWALLEX_SANDBOX_API_KEY',stripe:'STRIPE_SECRET_KEY',paypal:live?'PAYPAL_CLIENT_SECRET':'PAYPAL_SANDBOX_CLIENT_SECRET'};
 const key=process.env[names[provider]];
 if(!key)throw fail();
 return key;
}
function signature(provider,payload){
 return createHmac('sha256',secret(provider)).update('8tsun8-checkout-return-v1|'+payload).digest('base64url');
}
function issue(provider,orderId,now=Date.now()){
 if(!providers.has(provider)||!/^[-\w]{1,100}$/.test(orderId||''))throw fail();
 const payload=Buffer.from(JSON.stringify({provider,orderId,expires:now+lifetime})).toString('base64url');
 return payload+'.'+signature(provider,payload);
}
function verify(token,provider,orderId,now=Date.now()){
 if(!providers.has(provider)||typeof token!=='string'||token.length>700)throw fail();
 const [payload,mac,...extra]=token.split('.');
 if(extra.length||!payload||!mac||!/^[\w-]+$/.test(payload)||!/^[\w-]{43}$/.test(mac))throw fail();
 const expected=Buffer.from(signature(provider,payload)),given=Buffer.from(mac);
 if(expected.length!==given.length||!timingSafeEqual(expected,given))throw fail();
 let data;try{data=JSON.parse(Buffer.from(payload,'base64url').toString());}catch{throw fail();}
 if(data.provider!==provider||data.orderId!==orderId||!Number.isSafeInteger(data.expires)||data.expires<=now||data.expires>now+lifetime)throw fail();
 return data;
}
function forOrder(provider,order,result='success'){
 // Keep the provider idempotency payload stable when the creation request retries.
 // Use a date bucket, capped by the server clock, so a fast customer clock cannot
 // create an unusable (or arbitrarily long-lived) capability.
 const created=Date.parse(order.createdAt||'');
 const day=86400000,today=Math.floor(Date.now()/day)*day;
 const issued=Number.isFinite(created)?Math.min(Math.floor(created/day)*day,today):today;
 return url(provider,order.id,result,issued);
}
function url(provider,orderId,result='success',now=Date.now()){
 const params=new URLSearchParams({[provider==='airwallex'?'recover':provider+'_return']:provider==='airwallex'?'1':result,order_id:orderId,checkout_token:issue(provider,orderId,now)});
 return 'https://www.8tsun8.com/?'+params;
}

// The return capability restores an existing checkout. It never proves payment
// and never grants access to merchant functions or issues a paid-order token.
function restore(provider,row,orderId){
 if(!row||row.order_snapshot?.id!==orderId)throw fail();
 const order=JSON.parse(JSON.stringify(row.order_snapshot));
 for(const key of Object.keys(order)){
  if(/Token$/.test(key)||/^(airwallex|stripe|paypal)/.test(key))delete order[key];
 }
 const clean=value=>{
  if(!value||typeof value!=='object')return;
  for(const [key,v] of Object.entries(value)){
   if(typeof v==='string'&&/^\[image (?:not stored|stored in browser)\]$/.test(v))value[key]='';
   else if(v&&typeof v==='object')clean(v);
  }
 };
 clean(order);
 order.payMethod={airwallex:'Airwallex',stripe:'Stripe',paypal:'PayPal'}[provider];
 order.paymentStatus='pending';order.status='等待付款';
 order.checkoutServerPaid=(row.status||row.payment_status)==='paid';
 if(provider==='airwallex'){
  order.airwallexFpsAttempt=row.fps_attempt||0;
  if(row.status!=='cancelled'){
   order.airwallexSessionId=row.payment_link_id;
   order.airwallexCheckoutPending=true;
   if(row.payment_link_url)order.airwallexPaymentUrl=row.payment_link_url;
   const type=row.payment_kind;
   if(['fps','alipaycn','alipayhk','wechatpay'].includes(type)){
    order.airwallexQrMethod=type;order.airwallexFpsStarted=type==='fps';
    order.airwallexWalletRedirect=Boolean(row.fps_qr?.redirectUrl);
    order.airwallexSelectedMethod=({alipaycn:'alipay',wechatpay:'wechat'})[type]||type;
   }else{
    order.airwallexSessionKind=type;
    if(type==='unionpay')order.airwallexSelectedMethod='unionpay';
   }
  }
 }else if(provider==='stripe'){
  order.stripeSessionId=row.stripe_session_id;
  order.stripeSelectedMethod=row.payment_method||'card';
  order.stripeSessionRetired=row.status==='cancelled';
  order.stripeCheckoutPending=row.status!=='cancelled';
 }else{
  order.paypalOrderId=row.paypal_order_id;order.paypalCheckoutPending=true;
 }
 return order;
}
async function recover(provider,orderId,token){
 verify(token,provider,orderId);
 const {neon}=require('@neondatabase/serverless');
 if(!process.env.DATABASE_URL)throw Object.assign(new Error('Checkout recovery is temporarily unavailable.'),{status:503});
 const sql=neon(process.env.DATABASE_URL);
 let rows;
 if(provider==='airwallex')rows=await sql`SELECT order_snapshot,status,payment_link_id,payment_link_url,payment_kind,fps_attempt,fps_qr FROM tsun_airwallex_orders WHERE merchant_order_id=${orderId}`;
 else if(provider==='stripe')rows=await sql`SELECT order_snapshot,status,stripe_session_id,payment_method FROM tsun_stripe_orders WHERE merchant_order_id=${orderId}`;
 else rows=await sql`SELECT order_snapshot,payment_status,paypal_order_id FROM tsun_paypal_orders WHERE merchant_order_id=${orderId}`;
 return restore(provider,rows[0],orderId);
}
module.exports={issue,verify,url,forOrder,restore,recover};
