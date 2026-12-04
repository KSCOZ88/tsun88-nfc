'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const stripe=require('../server/stripe-orders');
const returns=require('../server/checkout-return');
const locks=require('../server/payment-attempt-lock');

// Run the real order/session coordination against an in-memory SQL adapter and
// provider. Any unexpected query or outbound request fails the test.
function setup(t){
 const environment={STRIPE_SECRET_KEY:'sk_live_example',STRIPE_PUBLISHABLE_KEY:'pk_live_example',VERCEL_ENV:'production',DATABASE_URL:'postgresql://unused@mock.invalid/test'};
 const saved=Object.fromEntries(Object.keys(environment).map(name=>[name,process.env[name]]));
 Object.assign(process.env,environment);
 const rows=new Map(),sessions=new Map(),requests=[],attemptTimes=new Map(),idempotency=new Map();
 const faults={createResponse:false};
 // The cross-provider state machine is exercised in paypal-payment-safety;
 // keep this suite focused on real Stripe session and order coordination.
 t.mock.method(locks,'assertPaymentProviderAvailable',async()=>({available:true}));
 t.mock.method(locks,'claimPaymentAttempt',async(_sql,identity)=>identity);
 t.mock.method(locks,'releasePaymentAttempt',async()=>({released:true}));
 t.mock.method(returns,'startAttempt',async(_sql,provider,id,key)=>{
  const identity=provider+'|'+id+'|'+key;
  if(!attemptTimes.has(identity))attemptTimes.set(identity,Date.now());
  return attemptTimes.get(identity);
 });
 let nextSession=1;
 const sql=async(parts,...values)=>{
  const query=parts.join('?').replace(/\s+/g,' ').trim();
  if(/^(CREATE TABLE|ALTER TABLE)/.test(query))return [];
  if(query.startsWith('INSERT INTO tsun_stripe_orders(')){
   const [id,email,amount,binding,snapshot,previews,method]=values;
   if(rows.has(id))return [];
   rows.set(id,{merchant_order_id:id,email,amount_cents:amount,order_binding:binding,
    order_snapshot:JSON.parse(snapshot),previews:JSON.parse(previews),payment_method:method,
    status:'creating',checkout_attempt:1,stripe_session_id:null,stripe_session_url:null});
   return [{merchant_order_id:id}];
  }
  if(query.startsWith('SELECT ')&&query.includes('FROM tsun_stripe_orders WHERE merchant_order_id=')){
   return rows.has(values[0])?[structuredClone(rows.get(values[0]))]:[];
  }
  if(query.startsWith('UPDATE tsun_stripe_orders SET stripe_session_id=?,stripe_session_url=?,status=\'pending\'')){
   const [id,url,orderId,attempt,repeated]=values,row=rows.get(orderId);
   if(row?.checkout_attempt!==attempt||!(row.status==='creating'&&!row.stripe_session_id||row.status==='pending'&&row.stripe_session_id===repeated))return [];
   Object.assign(row,{stripe_session_id:id,stripe_session_url:url,status:'pending'});
   return [{merchant_order_id:orderId}];
  }
  if(query.startsWith('UPDATE tsun_stripe_orders SET stripe_session_id=NULL,stripe_session_url=NULL,payment_method=')){
   const [method,editEmail,email,,binding,frozenSnapshot,orderId,sessionId]=values,row=rows.get(orderId);
   if(row?.status!=='pending'||row.stripe_session_id!==sessionId)return [];
   Object.assign(row,{stripe_session_id:null,stripe_session_url:null,payment_method:method,status:'creating',checkout_attempt:row.checkout_attempt+1});
   if(editEmail)Object.assign(row,{email,order_binding:binding});
   row.order_snapshot=JSON.parse(frozenSnapshot);
   return [{checkout_attempt:row.checkout_attempt}];
  }
  if(query.startsWith('UPDATE tsun_stripe_orders SET status=\'cancelled\' WHERE merchant_order_id=')){
   const [orderId,sessionId]=values,row=rows.get(orderId);
   if(row?.status!=='pending'||row.stripe_session_id!==sessionId)return [];
   row.status='cancelled';return [{merchant_order_id:orderId}];
  }
  if(query.startsWith('DELETE FROM tsun_stripe_orders WHERE merchant_order_id=')){
   rows.delete(values[0]);return [];
  }
  throw new Error('Unexpected test SQL: '+query);
 };
 const dbPath=require.resolve('@neondatabase/serverless');
 require(dbPath);
 const dbModule=require.cache[dbPath];
 const originalDbExports=dbModule.exports;
 const storePath=require.resolve('../server/stripe-order-store');
 const originalStore=require.cache[storePath];
 dbModule.exports={...originalDbExports,neon:()=>sql};
 delete require.cache[storePath];
 const store=require(storePath);
 dbModule.exports=originalDbExports;
 t.after(()=>{
  if(originalStore)require.cache[storePath]=originalStore;else delete require.cache[storePath];
  for(const [name,value] of Object.entries(saved)){
   if(value===undefined)delete process.env[name];else process.env[name]=value;
  }
 });
 t.mock.method(global,'fetch',async(url,options={})=>{
  assert.ok(url.startsWith('https://api.stripe.com/v1/checkout/sessions'),'no wallet-domain, database or mail request is permitted');
  requests.push({url,options});
  if(url==='https://api.stripe.com/v1/checkout/sessions'){
   assert.equal(options.method,'POST');
   const key=options.headers['Idempotency-Key'];
   if(idempotency.has(key)){
    const existing=idempotency.get(key);assert.equal(options.body.toString(),existing.body,'retries must retain the entire provider payload');
    return Response.json(existing.session);
   }
   const form=options.body,id='cs_live_inline'+nextSession++;
   const custom=form.get('ui_mode')==='custom';
   const metadata={};
   for(const [key,value] of form)if(/^metadata\[/.test(key))metadata[key.slice(9,-1)]=value;
   const session={id,status:'open',payment_status:'unpaid',client_reference_id:form.get('client_reference_id'),
    customer_email:form.get('customer_email'),currency:'hkd',metadata,
    amount_total:Number(form.get('line_items[0][quantity]'))*29900+Number(form.get('line_items[1][quantity]')||0)*300,
    client_secret:custom?id+'_secret_mock':null,url:custom?null:'https://checkout.stripe.com/c/pay/'+id};
   sessions.set(id,session);
   idempotency.set(key,{session,body:options.body.toString()});
   if(faults.createResponse){faults.createResponse=false;throw new Error('Simulated response lost after Stripe creates the session');}
   return Response.json(session);
  }
  const id=url.split('/')[6],session=sessions.get(id);
  assert.ok(session,'requested session must exist');
  if(url.endsWith('/expire')){
   assert.equal(options.method,'POST');assert.equal(session.status,'open');session.status='expired';
  }
  return Response.json(session);
 });
 return {rows,sessions,requests,store,faults,creates:()=>requests.filter(item=>item.url.endsWith('/checkout/sessions'))};
}
function order(id='inline-order'){
 return {id,customerEmail:'shopper@example.com',items:[{decorItems:{front:[{},{}],back:[{}]}},{decorItems:{front:[],back:[]}}],total:1};
}
const origin={origin:'https://www.8tsun8.com'};

test('inline card creates a custom HKD session with authoritative pricing, signed return and no wallet-domain dependency',async t=>{
 const env=setup(t),draft=order();
 const result=await stripe.createSession(origin,draft,[],'zh-Hant','inline_card');
 const request=env.creates()[0],form=request.options.body;
 assert.equal(request.options.headers['Stripe-Version'],'2025-09-30.clover');
 assert.equal(request.options.headers['Idempotency-Key'],'tsun88-checkout-inline-order-1');
 assert.equal(form.get('ui_mode'),'custom');assert.equal(form.get('payment_method_types[0]'),'card');
 assert.equal(form.get('locale'),'zh-HK');assert.equal(result.language,'zh-Hant');
 assert.equal(form.get('adaptive_pricing[enabled]'),'false');
 assert.equal(form.get('line_items[0][quantity]'),'2');assert.equal(form.get('line_items[0][price_data][unit_amount]'),'29900');
 assert.equal(form.get('line_items[1][quantity]'),'3');assert.equal(result.totalCents,60700);
 assert.equal(form.get('line_items[0][price_data][currency]'),'hkd');
 assert.equal(form.get('line_items[1][price_data][currency]'),'hkd');
 assert.ok(form.has('return_url'));assert.ok(!form.has('success_url')&&!form.has('cancel_url'));
 assert.equal(result.clientSecret,result.id+'_secret_mock');assert.ok(!('url' in result)&&!('walletDomain' in result));
 const url=new URL(result.returnUrl);
 assert.equal(url.origin,'https://www.8tsun8.com');assert.equal(url.searchParams.get('session_id'),result.id);
 assert.equal(returns.verify(url.searchParams.get('checkout_token'),'stripe',draft.id).orderId,draft.id);
 assert.equal(env.rows.get(draft.id).payment_method,'inline_card');
 assert.equal(env.rows.get(draft.id).status,'pending');
 assert.equal(env.sessions.get(result.id).payment_status,'unpaid');
});

test('inline card resumes the same live session without creating a second chargeable checkout',async t=>{
 const env=setup(t),draft=order();
 const first=await stripe.createSession(origin,draft,[],'en','inline_card');
 const resumed=await stripe.createSession(origin,draft,[],'en','inline_card');
 assert.deepEqual(resumed,first);assert.equal(env.creates().length,1);
 assert.equal(env.requests.at(-1).url,'https://api.stripe.com/v1/checkout/sessions/'+first.id);
 env.sessions.get(first.id).client_reference_id='another-order';
 await assert.rejects(()=>stripe.createSession(origin,draft,[],'en','inline_card'),{status:409});
 assert.equal(env.creates().length,1);
});

test('switching from hosted cards expires the old session before creating inline cards with a new attempt',async t=>{
 const env=setup(t),draft=order();
 const hosted=await stripe.createSession(origin,draft,[],'en','card');
 assert.ok(hosted.url);assert.ok(!hosted.clientSecret);
 await assert.rejects(()=>stripe.createSession(origin,draft,[],'en','inline_card'),{status:409});
 assert.equal(env.creates().length,1);
 draft.stripeSessionId=hosted.id;
 const inline=await stripe.createSession({...origin,switchPaymentMethod:true},draft,[],'en','inline_card');
 assert.notEqual(inline.id,hosted.id);assert.equal(env.sessions.get(hosted.id).status,'expired');
 assert.equal(env.requests.at(-2).url,'https://api.stripe.com/v1/checkout/sessions/'+hosted.id+'/expire');
 assert.equal(env.requests.at(-1).options.headers['Idempotency-Key'],'tsun88-checkout-inline-order-2');
 assert.equal(env.rows.get(draft.id).payment_method,'inline_card');
 assert.equal(env.rows.get(draft.id).checkout_attempt,2);
});

test('inline card email edits bind to the exact prepared session and close it before replacement',async t=>{
 const env=setup(t),draft=order();
 const first=await stripe.createSession(origin,draft,[],'en','inline_card');
 const correction={...draft,customerEmail:'corrected@example.com',stripeSessionId:first.id,stripeSessionEmail:draft.customerEmail};
 await assert.rejects(()=>stripe.createSession(origin,{...correction,stripeSessionId:'cs_live_wrong'},[],'en','inline_card'),{status:409});
 await assert.rejects(()=>stripe.createSession(origin,{...correction,stripeSessionEmail:'wrong@example.com'},[],'en','inline_card'),{status:409});
 const replacement=await stripe.createSession(origin,correction,[],'en','inline_card');
 assert.equal(env.sessions.get(first.id).status,'expired');assert.notEqual(replacement.id,first.id);
 assert.equal(env.rows.get(draft.id).email,correction.customerEmail);
 assert.equal(env.rows.get(draft.id).order_snapshot.customerEmail,correction.customerEmail);
 assert.equal(env.creates().at(-1).options.body.get('customer_email'),correction.customerEmail);
});

test('inline card can retire a prepared session for another provider after a bound email edit',async t=>{
 const env=setup(t),draft=order();
 const first=await stripe.createSession(origin,draft,[],'en','inline_card');
 const corrected={...draft,customerEmail:'corrected@example.com',stripeSessionEmail:draft.customerEmail};
 await assert.rejects(()=>env.store.expireForAlternateProvider({...corrected,stripeSessionEmail:'wrong@example.com'},first.id),{status:409});
 assert.deepEqual(await env.store.expireForAlternateProvider(corrected,first.id),{retired:true});
 assert.equal(env.sessions.get(first.id).status,'expired');assert.equal(env.rows.get(draft.id).status,'cancelled');
});

test('submitted or paid inline sessions cannot be replaced or charged again',async t=>{
 const env=setup(t),draft=order();
 const first=await stripe.createSession(origin,draft,[],'en','inline_card');
 env.sessions.get(first.id).status='complete';
 await assert.rejects(()=>stripe.createSession(origin,draft,[],'en','inline_card'),{status:409});
 await assert.rejects(()=>stripe.createSession({...origin,switchPaymentMethod:true},draft,[],'en','card'),{status:409});
 env.rows.get(draft.id).status='paid';
 await assert.rejects(()=>stripe.createSession(origin,draft,[],'en','inline_card'),{status:409});
 assert.equal(env.creates().length,1);
});

test('inline cards reject missing browser keys, unapproved origins and previews before creating anything',async t=>{
 const env=setup(t),draft=order();
 delete process.env.STRIPE_PUBLISHABLE_KEY;
 await assert.rejects(()=>stripe.createSession(origin,draft,[],'en','inline_card'),{status:503});
 process.env.STRIPE_PUBLISHABLE_KEY='pk_live_example';
 await assert.rejects(()=>stripe.createSession({origin:'https://untrusted.example'},draft,[],'en','inline_card'),{status:403});
 await assert.rejects(()=>stripe.createSession({},draft,[],'en','inline_card'),{status:403});
 process.env.VERCEL_ENV='preview';
 await assert.rejects(()=>stripe.createSession(origin,draft,[],'en','inline_card'),{status:403,code:'PREVIEW_PAYMENT_DISABLED'});
 assert.equal(env.rows.size,0);assert.equal(env.requests.length,0);
});

test('inline card payment verification requires paid state and the original order, amount, currency and email binding',async t=>{
 const env=setup(t),draft=order();
 const checkout=await stripe.createSession(origin,draft,[],'en','inline_card');
 const paid={...env.sessions.get(checkout.id),payment_status:'paid',status:'complete',customer_details:{email:'billing@example.com'}};
 assert.equal(stripe.verifyPaidSession(paid,draft).totalCents,60700);
 for(const changed of [
  {...paid,payment_status:'unpaid'},
  {...paid,client_reference_id:'wrong-order'},
  {...paid,amount_total:1},
  {...paid,currency:'usd'},
  {...paid,metadata:{...paid.metadata,item_count:'1'}},
  {...paid,metadata:{...paid.metadata,decor_count:'0'}},
  {...paid,metadata:{...paid.metadata,wallet_order_email_hash:'0'.repeat(64)}}
 ])assert.throws(()=>stripe.verifyPaidSession(changed,draft),{status:409});
 assert.throws(()=>stripe.verifyPaidSession(paid,{...draft,customerEmail:'attacker@example.com'}),{status:409});
});

test('a lost Stripe create response retries the same payable session, return token and original language',async t=>{
 const env=setup(t),draft=order('interrupted-order');
 env.faults.createResponse=true;
 await assert.rejects(()=>stripe.createSession(origin,draft,[],'en','inline_card'));
 assert.equal(env.rows.get(draft.id).status,'creating');
 assert.equal(env.rows.get(draft.id).checkout_attempt,1);assert.equal(env.sessions.size,1);
 const retried=await stripe.createSession(origin,draft,[],'zh-Hant','inline_card');
 assert.equal(retried.id,[...env.sessions.keys()][0]);assert.equal(env.sessions.size,1);
 assert.equal(retried.language,'en');assert.equal(env.rows.get(draft.id).status,'pending');
});

test('a conflicting provider lock blocks Stripe before it creates a payable session',async t=>{
 const env=setup(t);
 t.mock.method(locks,'assertPaymentProviderAvailable',async()=>{throw Object.assign(new Error('Existing PayPal payment'),{status:409});});
 await assert.rejects(()=>stripe.createSession(origin,order(),[],'en','inline_card'),{status:409});
 assert.equal(env.rows.size,0);assert.equal(env.sessions.size,0);
});


test('switching to a new language persists that attempt payload before an interrupted Stripe create',async t=>{
 const env=setup(t),draft=order('switch-language-order');
 const original=await stripe.createSession(origin,draft,[],'en','card');
 draft.stripeSessionId=original.id;
 env.faults.createResponse=true;
 await assert.rejects(()=>stripe.createSession({...origin,switchPaymentMethod:true},draft,[],'zh-Hant','inline_card'));
 assert.equal(env.rows.get(draft.id).order_snapshot.language,'zh-Hant');
 const recovered=await stripe.createSession(origin,draft,[],'en','inline_card');
 assert.equal(recovered.language,'zh-Hant');assert.equal(env.sessions.size,2);
 assert.equal(env.sessions.get(original.id).status,'expired');
});
