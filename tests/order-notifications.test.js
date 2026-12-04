'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createNotificationService,notificationPayload}=require('../server/order-notifications');

const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB9sAAAAASUVORK5CYII=';
const clone=value=>JSON.parse(JSON.stringify(value));
function order(overrides={}){
 return {id:'TS-NOTIFICATION-1',customerEmail:'customer@example.com',language:'en',paidAmountCents:30200,
  items:[{petName:'Lucky',baseLabel:'Ocean',decorItems:{front:[{}],back:[]}}],
  shipName:'Alex',shipPhone:'51234567',shipAddress:'8 Test Street, Hong Kong',
  cloudProfile:{publicUrl:'https://www.8tsun8.com/p/lucky'},...overrides};
}
function completed(provider='paypal',overrides={}){
 return {provider,paymentId:provider+'_paid_001',stage:'order_completed',order:order(overrides),
  previews:['front','back'].map(label=>({name:label+'.png',label,data:png})),
  attachments:['plate','portrait','back'].map(name=>({name:name+'.png',data:png}))};
}

// A lazy SQL adapter models the database's leases, recipient flags and rollback.
// No provider, SMTP, review database or production database is contacted.
function memoryDatabase(){
 let jobs=new Map(),ledgers=new Map(),now=Date.now();
 const statements=new WeakMap(),calls=[];
 const jobKey=(provider,id,stage)=>[provider,id,stage].join('|');
 const ledgerKey=(table,id,stage)=>[table,id,stage].join('|');
 const copyMap=map=>new Map([...map].map(([key,value])=>[key,clone(value)]));
 async function execute(text,values=[]){
  const q=text.replace(/\s+/g,' ').trim();calls.push({q,values:clone(values)});
  if(q.startsWith('SELECT pg_advisory_xact_lock'))return [];
  if(/^(CREATE|ALTER) /.test(q))return [];
  if(q.startsWith('INSERT INTO tsun_order_notifications ')){
   const [provider,id,stage,paymentId,mailOrder,previews,attachments]=values;
   const key=jobKey(provider,id,stage),incoming=JSON.parse(mailOrder),prior=jobs.get(key);
   if(prior&&(prior.payment_id!==paymentId||prior.mail_order.customerEmail.toLowerCase()!==incoming.customerEmail.toLowerCase()||
      prior.mail_order.paidAmountCents!==incoming.paidAmountCents)){
    assert.match(q,/THEN tsun_order_notifications\.mail_order ELSE NULL END/);
    throw Object.assign(new Error('null value in column mail_order'),{code:'23502',column:'mail_order'});
   }
   if(!prior)jobs.set(key,{payment_provider:provider,merchant_order_id:id,stage,payment_id:paymentId,
    mail_order:incoming,customer_previews:JSON.parse(previews),production_attachments:JSON.parse(attachments),
    created_at:now,available_at:now,processing_until:null,lease:null,attempts:0,last_error:null,completed_at:null});
   return [{provider,orderId:id,stage}];
  }
  if(q.startsWith('SELECT * FROM tsun_order_notifications')){
   const row=jobs.get(jobKey(...values));return row?[clone(row)]:[];
  }
  if(q.startsWith('UPDATE tsun_order_notifications SET lease=$1,')){
   const [lease,provider,id,stage]=values,row=jobs.get(jobKey(provider,id,stage));
   if(!row||row.completed_at||row.available_at>now||row.processing_until>now)return [];
   row.lease=lease;row.processing_until=now+240000;row.attempts++;return [clone(row)];
  }
  if(q.startsWith('UPDATE tsun_order_notifications SET lease=NULL')){
   const [complete,error,provider,id,stage,lease]=values,row=jobs.get(jobKey(provider,id,stage));
   if(row?.lease===lease){row.lease=null;row.processing_until=null;row.completed_at=complete?now:null;
    row.available_at=now+Math.min(row.attempts*5,60)*60000;row.last_error=error;}
   return [];
  }
  if(q.startsWith('UPDATE tsun_order_notifications SET available_at=now()')){
   const row=jobs.get(jobKey(...values));if(row&&!row.completed_at)row.available_at=now;return [];
  }
  if(q.startsWith('SELECT payment_provider AS provider')){
   const [provider,,limit]=values;
   return [...jobs.values()].filter(row=>!row.completed_at&&row.available_at<=now&&
    (!row.processing_until||row.processing_until<now)&&(!provider||row.payment_provider===provider))
    .sort((a,b)=>a.available_at-b.available_at||a.created_at-b.created_at).slice(0,limit)
    .map(row=>({provider:row.payment_provider,orderId:row.merchant_order_id,stage:row.stage}));
  }
  const table=q.match(/(?:INSERT INTO|FROM|UPDATE) (tsun_(?:stripe|paypal|airwallex)_mail)\b/)?.[1];
  if(table&&q.startsWith('INSERT INTO ')){
   const airwallex=table==='tsun_airwallex_mail';
   const [id,middle,last]=values,stage=airwallex?last:middle,key=ledgerKey(table,id,stage);
   if(!ledgers.has(key))ledgers.set(key,{customer_sent:false,merchant_sent:false,processing_until:null,
    ...(airwallex?{payment_link_id:middle}:{})});
   return [];
  }
  if(table&&q.startsWith('SELECT customer_sent')){
   const row=ledgers.get(ledgerKey(table,...values));return row?[clone(row)]:[];
  }
  if(table&&q.includes("SET processing_until=now()+interval '4 minutes'")){
   const row=ledgers.get(ledgerKey(table,...values));
   if(!row||row.processing_until>now||(row.customer_sent&&(values[1]!=='order_completed'||row.merchant_sent)))return [];
   row.processing_until=now+240000;row.lease=new Date(row.processing_until).toISOString();return [clone(row)];
  }
  if(table&&/SET (customer|merchant)_sent=true/.test(q)){
   const [id,stage,lease]=values,row=ledgers.get(ledgerKey(table,id,stage));
   if(row?.lease!==lease)return [];
   const field=q.match(/SET ((?:customer|merchant)_sent)=true/)[1];row[field]=true;return [{[field]:true}];
  }
  if(table&&q.includes('SET processing_until=NULL')){
   const [id,stage,lease]=values,row=ledgers.get(ledgerKey(table,id,stage));
   if(row?.lease===lease){row.processing_until=null;delete row.lease;}return [];
  }
  throw Error('Unexpected mock SQL: '+q);
 }
 function sql(strings,...values){
  const text=strings.reduce((q,part,index)=>q+(index?'$'+index:'')+part,'');
  let result;
  const lazy={then(resolve,reject){result||=execute(text,values);return result.then(resolve,reject);},
   catch(reject){return this.then(undefined,reject);}};
  statements.set(lazy,{text,values});return lazy;
 }
 sql.query=execute;
 sql.transaction=async queries=>{
  const oldJobs=copyMap(jobs),oldLedgers=copyMap(ledgers);
  try{const results=[];for(const query of queries){const statement=statements.get(query);assert.ok(statement,'transaction accepts lazy queries');
   results.push(await execute(statement.text,statement.values));}return results;}
  catch(error){jobs=oldJobs;ledgers=oldLedgers;throw error;}
 };
 return {sql,calls,get jobs(){return jobs;},get ledgers(){return ledgers;},advance(ms){now+=ms;}};
}

function harness(options={}){
 const memory=memoryDatabase(),sent=[],merchant=[],saved=[],background=[];
 const service=createNotificationService({database:()=>memory.sql,canSend:()=>true,
  send:async(mail,id)=>{sent.push({mail:clone(mail),id});return options.send?options.send(mail,id):{sent:true};},
  sendMerchant:async(mailOrder,files,id)=>{merchant.push({order:clone(mailOrder),files:clone(files),id});
   return options.sendMerchant?options.sendMerchant(mailOrder,files,id):{sent:true};},
  saveProduction:async(provider,mailOrder,files,paymentId)=>saved.push({provider,order:clone(mailOrder),files:clone(files),paymentId}),
  waitUntil:promise=>background.push(promise)});
 async function drain(){while(background.length)await Promise.all(background.splice(0));}
 return {...memory,memory,service,sent,merchant,saved,background,drain};
}

test('PayPal receipts are durable and render without any browser-generated images',async()=>{
 const h=harness(),original=order({paypalOrderToken:'never-persist',nfcProfile:{photo:'data:image/png;base64,private'}});
 const key=await h.service.enqueueNotification({provider:'paypal',paymentId:'PAYPAL_RECEIPT_1',stage:'payment_received',order:original});
 assert.equal(h.sent.length,0,'enqueue does not send mail');
 original.customerEmail='changed@example.com';original.items[0].petName='Changed';
 const stored=[...h.memory.jobs.values()][0];
 assert.equal(stored.mail_order.customerEmail,'customer@example.com');assert.ok(!('paypalOrderToken' in stored.mail_order));
 assert.equal(stored.mail_order.nfcProfile.photo,'[image not stored]');
 const result=await h.service.processNotification(key);
 assert.deepEqual(result,{queued:true,customerSent:true,merchantSent:false,pending:false,complete:true});
 assert.equal(h.sent.length,1);assert.deepEqual(h.sent[0].mail.attachments,[]);
 assert.match(h.sent[0].mail.html,/Payment received/);assert.match(h.sent[0].mail.html,/PayPal/);
 assert.match(h.sent[0].mail.html,/Lucky/);assert.doesNotMatch(h.sent[0].mail.html,/Changed/);
 assert.equal(h.merchant.length,0);
});

test('Airwallex background receipts respect the saved English or Traditional Chinese language',async()=>{
 for(const locale of ['en','zh-Hant']){
  const h=harness(),key=await h.service.enqueueNotification({provider:'airwallex',paymentId:'intent_'+locale,
   stage:'payment_received',order:order({language:locale})});
  await h.service.processNotification(key);
  assert.match(h.sent[0].mail.html,locale==='en'?/Payment received/:/付款成功/);
  assert.match(h.sent[0].mail.html,locale==='en'?/Total paid/:/實付金額/);
  assert.match(h.sent[0].mail.html,/Airwallex/);
 }
});

test('completion retries use the saved full mail order, previews and production files after the browser closes',async()=>{
 let merchantReady=false;
 const h=harness({sendMerchant:async()=>({sent:merchantReady})}),args=completed('stripe');
 const key=await h.service.enqueueNotification(args);
 args.order.shipAddress='Wrong replacement address';args.previews.length=0;args.attachments.length=0;
 const first=await h.service.processNotification(key);
 assert.equal(first.customerSent,true);assert.equal(first.merchantSent,false);assert.equal(first.pending,true);
 assert.equal(h.sent.length,1);assert.equal(h.sent[0].mail.attachments.length,2);
 assert.match(h.sent[0].mail.html,/Lucky/);assert.match(h.sent[0].mail.html,/HK\$302\.00/);
 assert.equal(h.saved[0].order.shipAddress,'8 Test Street, Hong Kong');
 assert.equal(h.saved[0].order.items[0].baseLabel,'Ocean');
 assert.equal(h.saved[0].files.length,3);
 merchantReady=true;h.memory.advance(6*60000);
 const retried=await h.service.retryPending({provider:'stripe'});
 assert.equal(retried.length,1);assert.equal(retried[0].complete,true);
 assert.equal(h.sent.length,1,'successful customer recipient is not retried');
 assert.equal(h.merchant.length,2);assert.equal(h.merchant[1].order.shipAddress,'8 Test Street, Hong Kong');
 assert.equal(h.merchant[1].files.length,3);assert.equal(h.merchant[0].id,h.merchant[1].id);
 await h.service.processNotification(key);assert.equal(h.sent.length,1);assert.equal(h.merchant.length,2);
});

test('a customer SMTP failure does not lose or duplicate successful merchant delivery',async()=>{
 let customerReady=false;
 const h=harness({send:async()=>({sent:customerReady})}),key=await h.service.enqueueNotification(completed());
 assert.deepEqual(await h.service.processNotification(key),{queued:true,customerSent:false,merchantSent:true,pending:true,complete:false});
 customerReady=true;h.memory.advance(6*60000);await h.service.retryPending();
 assert.equal(h.sent.length,2);assert.equal(h.merchant.length,1);
 assert.equal((await h.service.getNotificationStatus(key)).complete,true);
});

test('duplicate enqueue and simultaneous workers deliver each provider/stage/recipient once',async()=>{
 const h=harness(),args=completed();
 const key=await h.service.enqueueNotification(args);await h.service.enqueueNotification(args);
 await Promise.all([h.service.processNotification(key),h.service.processNotification(key)]);
 assert.equal(h.sent.length,1);assert.equal(h.merchant.length,1);
 const other=await h.service.enqueueNotification({...args,provider:'stripe',paymentId:'stripe_same_order'});
 await h.service.processNotification(other);
 assert.equal(h.sent.length,2);assert.equal(h.merchant.length,2);
 assert.notEqual(h.sent[0].id,h.sent[1].id,'provider is part of the delivery identity');
});

test('legacy recipient flags prevent a new durable job from resending already handled messages',async()=>{
 const h=harness(),args=completed('airwallex'),key=await h.service.enqueueNotification(args);
 h.memory.ledgers.set('tsun_airwallex_mail|'+args.order.id+'|order_completed',{
  customer_sent:true,merchant_sent:false,processing_until:null,payment_link_id:args.paymentId});
 await h.service.processNotification(key);
 assert.equal(h.sent.length,0);assert.equal(h.merchant.length,1);
 assert.equal((await h.service.getNotificationStatus(key)).complete,true);
});

test('existing pending jobs can be inspected and retried without re-uploading images',async()=>{
 let ready=false;const h=harness({sendMerchant:async()=>({sent:ready})}),args=completed();
 const key=await h.service.enqueueNotification(args);await h.service.processNotification(key);
 const request={provider:args.provider,paymentId:args.paymentId,stage:args.stage,order:{id:args.order.id},action:'status'};
 assert.deepEqual(await h.service.submitNotification(request),{queued:true,customerSent:true,merchantSent:false,pending:true,complete:false});
 ready=true;await h.service.submitNotification({...request,action:'retry'});await h.drain();
 assert.equal((await h.service.submitNotification(request)).complete,true);
 assert.equal(h.sent.length,1);assert.equal(h.merchant.length,2);
});

test('a status request does not invent a job and first-time retry requires the missing payload',async()=>{
 const h=harness(),args={provider:'paypal',paymentId:'paid_empty',stage:'order_completed',order:{id:'TS-EMPTY'},action:'status'};
 assert.deepEqual(await h.service.submitNotification(args),{queued:false,customerSent:false,merchantSent:false,pending:false,complete:false});
 assert.equal(h.memory.jobs.size,0);assert.equal(h.memory.ledgers.size,0);
 await assert.rejects(()=>h.service.submitNotification({...args,action:'retry'}),{status:409,message:'notification_payload_required'});
});

test('notification insert is lazy and identity conflicts roll back the caller transaction',async()=>{
 const h=harness(),args=completed();await h.service.ensureNotificationSchema(h.memory.sql);
 const query=h.service.notificationInsertQuery(h.memory.sql,args);
 assert.equal(h.memory.jobs.size,0,'no SQL runs before the transaction is awaited');
 await h.memory.sql.transaction([query]);assert.equal(h.memory.jobs.size,1);
 const second={...args,paymentId:'other_payment',order:order({id:'TS-OTHER'})};
 await assert.rejects(()=>h.memory.sql.transaction([
  h.service.notificationInsertQuery(h.memory.sql,second),
  h.service.notificationInsertQuery(h.memory.sql,{...args,paymentId:'conflicting_payment'})
 ]),{code:'23502',column:'mail_order'});
 assert.equal(h.memory.jobs.size,1,'the independent insert is rolled back too');
 await assert.rejects(()=>h.service.enqueueNotification({...args,order:order({customerEmail:'different@example.com'})}),{status:409});
 await assert.rejects(()=>h.service.enqueueNotification({...args,order:order({paidAmountCents:1})}),{status:409});
});

test('the first validated completion payload stays immutable across repeated submissions',async()=>{
 const h=harness(),args=completed(),key=await h.service.enqueueNotification(args);
 await h.service.enqueueNotification({...args,order:order({shipAddress:'A later browser value'})});
 await h.service.processNotification(key);
 assert.equal(h.merchant[0].order.shipAddress,'8 Test Street, Hong Kong');
});

test('completed notifications reject missing or malformed files before a job is created',async()=>{
 const h=harness(),args=completed();
 for(const invalid of [{...args,previews:[]},{...args,attachments:[]},
  {...args,previews:[{data:'data:image/png;base64,YQ=='},args.previews[1]]},
  {...args,order:order({shipAddress:''})},{...args,order:order({cloudProfile:{publicUrl:'javascript:alert(1)'}})}]){
  await assert.rejects(()=>h.service.enqueueNotification(invalid),{status:422});
 }
 assert.equal(h.memory.jobs.size,0);assert.equal(h.sent.length,0);
 assert.throws(()=>notificationPayload({...args,provider:'untrusted'}),{status:422});
});

test('the background sweep processes only existing due jobs and remains bounded',async()=>{
 const h=harness();
 assert.deepEqual(await h.service.retryPending(),[]);
 for(let i=0;i<4;i++)await h.service.enqueueNotification({provider:i===0?'stripe':'paypal',paymentId:'sweep_'+i,
  stage:'payment_received',order:order({id:'TS-SWEEP-'+i})});
 assert.equal((await h.service.retryPending({provider:'paypal',limit:100})).length,2);
 assert.equal(h.sent.length,2);assert.ok(h.sent.every(call=>call.mail.html.includes('PayPal')));
 assert.ok(h.memory.calls.every(call=>!call.q.includes('FROM tsun_paypal_orders')),'no historical order scan');
});

function endpoint(file,mocks,env={}){
 const {readFileSync}=require('node:fs'),{join}=require('node:path'),vm=require('node:vm');
 const module={exports:{}};
 vm.runInNewContext(readFileSync(join(__dirname,'..',file),'utf8'),{module,exports:module.exports,
  require:name=>Object.hasOwn(mocks,name)?mocks[name]:require(name),process:{env},Buffer,console});
 return module.exports;
}
function response(){
 return {code:200,body:null,setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;},end(){return this;}};
}

test('all paid-email APIs verify payment before status/retry and accept existing jobs without image uploads',async()=>{
 for(const provider of ['stripe','paypal','airwallex'])for(const action of ['status','retry']){
  const calls=[],mailOrder=order(),paymentId=provider+'_api_paid',body={type:'order_completed',action,order:mailOrder,
   sessionId:paymentId,paypalOrderId:paymentId,orderToken:'signed-token'};
  const result={queued:true,pending:true,customerSent:true,merchantSent:false};
  const mocks={
   '../server/order-review':{publishPaidReview:async()=>{throw Error('review must not be required for status/retry');}},
   '@vercel/functions':{waitUntil:()=>{throw Error('no review background task expected');}},
   '../server/order-notifications':{submitNotification:async args=>{calls.push(args);return result;}},
   '../server/stripe-orders':{cors(){},stripeSession:async id=>({id,payment_intent:'pi_paid',amount_total:30200}),
    verifyPaidSession(){calls.push('verified');},verifyOrderToken:()=>true},
   '../server/paypal-orders':{post:()=>true,bodyOf:req=>req.body,
    verifiedPaid:async()=>{calls.push('verified');return {row:{email:mailOrder.customerEmail,paypal_order_id:paymentId,
     capture_id:'capture_paid',amount_cents:30200},sql:{mock:true}};},
    error:(res,error)=>res.status(error.status||500).json({error:error.message})},
   '../server/airwallex-checkout':{method:()=>false,parseBody:req=>req.body,configuration:()=>({mode:'live'}),
    summary:()=>({orderId:mailOrder.id,totalCents:30200}),verifyToken:()=>true,
    handleError:(res,error)=>res.status(error.status||500).json({error:error.message})},
   '../server/airwallex-payment-verification':{verify:async()=>{calls.push('verified');return {paymentIntentId:'intent_paid'};}}
  };
  const file=provider==='stripe'?'api/paid-order-email.js':'api/'+provider+'-paid-order-email.js';
  const handler=endpoint(file,mocks,{AIRWALLEX_PAYMENT_LINKS_ENABLED:'true'}),res=response();
  await handler({method:'POST',headers:{},body},res);
  assert.equal(res.code,200,provider+' '+action);assert.equal(res.body,result);
  assert.equal(calls[0],'verified');assert.equal(calls[1].provider,provider);assert.equal(calls[1].action,action);
  assert.equal(calls[1].paymentId,paymentId);assert.equal(calls[1].previews.length,0);assert.equal(calls[1].attachments.length,0);
  assert.equal(calls[1].order.paidAmountCents,30200);
 }
});

test('a failed payment-token check never creates or retries an email task',async()=>{
 let submitted=0;
 const handler=endpoint('api/paid-order-email.js',{
  '../server/order-review':{publishPaidReview:async()=>{}},'@vercel/functions':{waitUntil(){}},
  '../server/order-notifications':{submitNotification:async()=>{submitted++;}},
  '../server/stripe-orders':{cors(){},stripeSession:async()=>({id:'session_paid'}),verifyPaidSession(){},verifyOrderToken:()=>false}
 });
 const res=response();await handler({method:'POST',headers:{},body:{type:'order_completed',action:'retry',order:order()}},res);
 assert.equal(res.code,401);assert.equal(submitted,0);
});

test('optional review storage failures do not roll back a saved completed notification',async()=>{
 const pending=[],calls=[];
 const handler=endpoint('api/paypal-paid-order-email.js',{
  '../server/order-review':{publishPaidReview:async()=>{calls.push('review');throw Error('review unavailable');}},
  '@vercel/functions':{waitUntil:promise=>pending.push(promise)},
  '../server/order-notifications':{submitNotification:async()=>{calls.push('saved');return {queued:true,pending:true,customerSent:false,merchantSent:false};}},
  '../server/paypal-orders':{post:()=>true,bodyOf:req=>req.body,verifiedPaid:async()=>({
   row:{email:'customer@example.com',paypal_order_id:'PAYPAL_PERSISTED',capture_id:'capture_paid',amount_cents:30200},sql:{}}),
   error:(res,error)=>res.status(error.status||500).json({error:error.message})}
 });
 const args=completed(),res=response();await handler({method:'POST',body:{...args,type:args.stage,orderToken:'verified'}},res);
 await Promise.all(pending);
 assert.equal(res.code,200);assert.equal(res.body.queued,true);assert.deepEqual(calls,['saved','review']);
});

test('the existing Stripe cron retries notifications only after authenticated production dispatch',async()=>{
 const calls=[],background=[];
 const mocks={
  '@vercel/functions':{waitUntil:promise=>background.push(promise)},
  '../server/stripe-order-store':{retryPending:async limit=>{assert.equal(limit,5);calls.push('stripe');return [];}},
  '../server/production-queue':{scheduleProductionSync(){throw Error('No production sync requested');}},
  '../server/postgres':{postgres(){throw Error('No database access expected');}},
  '../server/profile-change-mail':{scheduleProfileMail(){throw Error('No profile mail requested');}},
  '../server/paypal-orders':{reconcilePending:async limit=>{assert.equal(limit,3);calls.push('paypal');return [];}},
  '../server/order-notifications':{retryPending:async args=>{assert.equal(args.limit,2);calls.push('notifications');return [];}}
 };
 const worker=endpoint('api/stripe-webhook.js',mocks,{VERCEL_ENV:'production',CRON_SECRET:'test-worker-secret'});
 for(const authorization of [undefined,'Bearer incorrect']){
  const res=response();await worker({method:'GET',headers:{authorization}},res);
  assert.equal(res.code,200);assert.equal(res.body.webhook,'reachable');assert.equal(calls.length,0);
 }
 const unauthenticatedPost=response();await worker({method:'POST',headers:{}},unauthenticatedPost);
 assert.equal(unauthenticatedPost.code,503);assert.equal(calls.length,0);
 const allowed=response();await worker({method:'GET',headers:{authorization:'Bearer test-worker-secret'}},allowed);
 await Promise.all(background.splice(0));
 assert.equal(allowed.code,200);assert.equal(allowed.body.retry,'scheduled');assert.deepEqual(calls,['stripe','paypal','notifications']);
 calls.length=0;
 const preview=endpoint('api/stripe-webhook.js',mocks,{VERCEL_ENV:'preview',CRON_SECRET:'test-worker-secret'});
 await preview({method:'GET',headers:{authorization:'Bearer test-worker-secret'}},response());await Promise.all(background);
 assert.deepEqual(calls,['stripe'],'new live reconciliation and notification tasks do not run on preview');
});
