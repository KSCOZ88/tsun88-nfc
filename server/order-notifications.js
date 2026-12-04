'use strict';

// Only verified payment handlers may enqueue jobs. Keep the full delivery payload
// in the payment database so closing a browser or the review database cannot
// remove the information needed by a later notification attempt.
const {createHash,randomUUID}=require('node:crypto');
const {render,safeUrl,language}=require('./email-template');
const providers={stripe:'Stripe',paypal:'PayPal',airwallex:'Airwallex'};
const stages=new Set(['payment_received','order_completed','in_production','shipped']);
const tables={stripe:'tsun_stripe_mail',paypal:'tsun_paypal_mail',airwallex:'tsun_airwallex_mail'};
const pngSignature=Buffer.from([137,80,78,71,13,10,26,10]);
const fail=(message,status=422)=>Object.assign(new Error(message),{status});

function notificationKey(value){
 if(!value||!Object.hasOwn(providers,value.provider)||!stages.has(value.stage)||
    !/^[A-Za-z0-9_-]{1,120}$/.test(value.orderId||''))throw fail('Invalid notification identity.');
 if(value.paymentId!==undefined&&!/^[A-Za-z0-9_-]{1,160}$/.test(value.paymentId))throw fail('Invalid payment identity.');
 return {provider:value.provider,orderId:value.orderId,stage:value.stage,...(value.paymentId?{paymentId:value.paymentId}:{})};
}

function imageFiles(files,limit){
 if(!Array.isArray(files)||files.length>limit)throw fail('Invalid notification images.');
 return files.map((file,index)=>{
  const data=file?.data;
  if(typeof data!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(data)||
     !Buffer.from(data.slice(22),'base64').subarray(0,8).equals(pngSignature))throw fail('Invalid notification PNG.');
  return {name:String(file.name||('tag-'+index+'.png')).replace(/[\r\n/\\]/g,'-').slice(0,120),
   label:String(file.label||'').slice(0,200),data};
 });
}

function notificationPayload({provider,paymentId,stage,order,previews=[],attachments=[]}){
 const key=notificationKey({provider,paymentId,stage,orderId:order?.id});
 if(!key.paymentId||typeof order.customerEmail!=='string'||order.customerEmail.length>254||
    !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(order.customerEmail)||
    !Number.isSafeInteger(order.paidAmountCents)||order.paidAmountCents<=0||
    !Array.isArray(order.items)||order.items.length<1||order.items.length>20)throw fail('Invalid paid notification order.');
 const mailOrder=JSON.parse(JSON.stringify({...order,payMethod:providers[provider],paymentStatus:'paid',language:language(order)}));
 function strip(value){
  if(!value||typeof value!=='object')return;
  for(const [field,item] of Object.entries(value)){
   if(/token|secret|client.?secret/i.test(field)){delete value[field];continue;}
   if(typeof item==='string'&&item.startsWith('data:image/'))value[field]='[image not stored]';
   else if(item&&typeof item==='object')strip(item);
  }
 }
 strip(mailOrder);
 const customerPreviews=imageFiles(previews,40);
 const productionAttachments=stage==='order_completed'?imageFiles(attachments,60):[];
 if(stage==='order_completed'&&(
   customerPreviews.length!==mailOrder.items.length*2||productionAttachments.length!==mailOrder.items.length*3||
   ![mailOrder.shipName,mailOrder.shipPhone,mailOrder.shipAddress].every(value=>typeof value==='string'&&value.trim())||
   !safeUrl(mailOrder.cloudProfile?.publicUrl)))throw fail('Complete delivery details, previews and production files are required.');
 const payload={key,mailOrder,customerPreviews,productionAttachments};
 if(Buffer.byteLength(JSON.stringify(payload))>9*1024*1024)throw fail('Notification files are too large.',413);
 return payload;
}

function createNotificationService(dependencies={}){
 const database=dependencies.database||(()=>{
  if(!process.env.DATABASE_URL)throw fail('Notification database is unavailable.',503);
  return require('@neondatabase/serverless').neon(process.env.DATABASE_URL);
 });
 const send=dependencies.send||((mail,id)=>require('./gmail-mailer').sendGmail(mail,id));
 const sendMerchant=dependencies.sendMerchant||((order,files,id)=>require('./airwallex-order-mailer').sendMerchantProduction(order,files,id));
 const saveProduction=dependencies.saveProduction||((provider,order,files,paymentId)=>require('./paid-production-assets').savePaidProduction(provider,order,files,paymentId));
 const background=dependencies.waitUntil||(promise=>require('@vercel/functions').waitUntil(promise));
 const canSend=dependencies.canSend||(()=>process.env.VERCEL_ENV==='production');
 let schemaPromise;

 async function ensureNotificationSchema(sql=database()){
  schemaPromise||=sql.transaction([
   sql`SELECT pg_advisory_xact_lock(8828, 7)`,
   sql`CREATE TABLE IF NOT EXISTS tsun_order_notifications (
    payment_provider TEXT NOT NULL CHECK (payment_provider IN ('stripe','paypal','airwallex')),
    merchant_order_id TEXT NOT NULL, stage TEXT NOT NULL CHECK (stage IN ('payment_received','order_completed','in_production','shipped')),
    payment_id TEXT NOT NULL, mail_order JSONB NOT NULL,
    customer_previews JSONB NOT NULL DEFAULT '[]'::jsonb,
    production_attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    processing_until TIMESTAMPTZ, lease TEXT, attempts INTEGER NOT NULL DEFAULT 0,
    last_error TEXT, completed_at TIMESTAMPTZ,
    PRIMARY KEY(payment_provider,merchant_order_id,stage)
   )`,
   sql`CREATE INDEX IF NOT EXISTS tsun_order_notifications_pending
    ON tsun_order_notifications (available_at,created_at) WHERE completed_at IS NULL`,
   sql`ALTER TABLE tsun_order_notifications ENABLE ROW LEVEL SECURITY`
  ]).catch(error=>{schemaPromise=undefined;throw error;});
  await schemaPromise;
 }

 // This is deliberately a lazy Neon query, so PayPal can commit paid state and
 // its receipt job in one transaction. A different payment/email/amount at the
 // same identity violates NOT NULL and rolls that whole transaction back.
 function notificationInsertQuery(sql,args){
  const {key,mailOrder,customerPreviews,productionAttachments}=notificationPayload(args);
  return sql`INSERT INTO tsun_order_notifications
   (payment_provider,merchant_order_id,stage,payment_id,mail_order,customer_previews,production_attachments)
   VALUES (${key.provider},${key.orderId},${key.stage},${key.paymentId},${JSON.stringify(mailOrder)}::jsonb,
    ${JSON.stringify(customerPreviews)}::jsonb,${JSON.stringify(productionAttachments)}::jsonb)
   ON CONFLICT (payment_provider,merchant_order_id,stage) DO UPDATE SET mail_order=CASE
    WHEN tsun_order_notifications.payment_id=EXCLUDED.payment_id
     AND lower(tsun_order_notifications.mail_order->>'customerEmail')=lower(EXCLUDED.mail_order->>'customerEmail')
     AND tsun_order_notifications.mail_order->>'paidAmountCents'=EXCLUDED.mail_order->>'paidAmountCents'
    THEN tsun_order_notifications.mail_order ELSE NULL END
   RETURNING payment_provider AS provider,merchant_order_id AS "orderId",stage`;
 }

 async function enqueueNotification(args){
  const sql=args.sql||database();await ensureNotificationSchema(sql);
  try{
   const [key]=await notificationInsertQuery(sql,args);
   if(!key)throw fail('Notification could not be saved.',503);
   return key;
  }catch(error){
   if(error.code==='23502'&&error.column==='mail_order')throw fail('This notification belongs to a different payment.',409);
   throw error;
  }
 }

 async function ensureLedger(sql,key,paymentId,insert=true){
  const table=tables[key.provider];
  await sql.query(`CREATE TABLE IF NOT EXISTS ${table} (
   merchant_order_id TEXT NOT NULL,${key.provider==='airwallex'?'payment_link_id TEXT NOT NULL,':''}
   stage TEXT NOT NULL,customer_sent BOOLEAN NOT NULL DEFAULT false,merchant_sent BOOLEAN NOT NULL DEFAULT false,
   processing_until TIMESTAMPTZ,PRIMARY KEY(merchant_order_id,stage))`);
  if(!insert)return;
  if(key.provider==='airwallex'){
   await sql`INSERT INTO tsun_airwallex_mail (merchant_order_id,payment_link_id,stage)
    VALUES (${key.orderId},${paymentId},${key.stage}) ON CONFLICT DO NOTHING`;
  }else await sql.query(`INSERT INTO ${table} (merchant_order_id,stage) VALUES ($1,$2) ON CONFLICT DO NOTHING`,[key.orderId,key.stage]);
 }

 async function ledger(sql,key,paymentId){
  const [row]=await sql.query(`SELECT customer_sent,merchant_sent,processing_until${key.provider==='airwallex'?',payment_link_id':''}
   FROM ${tables[key.provider]} WHERE merchant_order_id=$1 AND stage=$2`,[key.orderId,key.stage]);
  if(key.provider==='airwallex'&&row&&row.payment_link_id!==paymentId)throw fail('Notification payment does not match the saved order.',409);
  return row||{};
 }
 function outcome(key,row,queued=true){
  const customerSent=Boolean(row.customer_sent),merchantSent=Boolean(row.merchant_sent);
  const complete=customerSent&&(key.stage!=='order_completed'||merchantSent);
  return {queued,customerSent,merchantSent,pending:queued&&!complete,complete};
 }

 async function readTask(sql,key){
  const [task]=await sql`SELECT * FROM tsun_order_notifications
   WHERE payment_provider=${key.provider} AND merchant_order_id=${key.orderId} AND stage=${key.stage}`;
  if(task&&key.paymentId&&task.payment_id!==key.paymentId)throw fail('Notification payment does not match this order.',409);
  return task;
 }
 async function getNotificationStatus(value,{sql=database()}={}){
  const key=notificationKey(value);await ensureNotificationSchema(sql);
  const task=await readTask(sql,key);
  await ensureLedger(sql,key,task?.payment_id||key.paymentId||'',false);
  return outcome(key,await ledger(sql,key,task?.payment_id||key.paymentId),Boolean(task));
 }

 function messageId(key,audience){
  return 'tsun-notification-'+key.provider+'-'+audience+'-'+createHash('sha256').update(key.orderId+'|'+key.stage).digest('hex');
 }
 async function sendCustomer(task,key){
  const files=task.customer_previews.map((file,index)=>({filename:file.name,
   content:file.data.slice(22),content_type:'image/png',content_id:'tag-preview-'+index}));
  const message=render(task.mail_order,key.stage,files.map((file,index)=>({src:'cid:'+file.content_id,label:task.customer_previews[index].label})));
  // A payment receipt intentionally also works without browser-generated images.
  return send({to:[task.mail_order.customerEmail],subject:message.subject,html:message.html,
   text:message.text.replace(/\\n/g,'\n'),attachments:files},messageId(key,'customer'));
 }

 async function processNotification(value){
  const key=notificationKey(value),sql=database();await ensureNotificationSchema(sql);
  if(!canSend())return getNotificationStatus(key,{sql});
  const lease=randomUUID();
  const [task]=await sql`UPDATE tsun_order_notifications SET lease=${lease},processing_until=now()+interval '4 minutes',attempts=attempts+1
   WHERE payment_provider=${key.provider} AND merchant_order_id=${key.orderId} AND stage=${key.stage}
    AND completed_at IS NULL AND available_at<=now() AND (processing_until IS NULL OR processing_until<now())
   RETURNING *`;
  if(!task)return getNotificationStatus(key,{sql});
  let mailLease=null,complete=false,errorCode=null;
  try{
   if(key.paymentId&&key.paymentId!==task.payment_id)throw fail('Notification payment does not match this order.',409);
   await ensureLedger(sql,key,task.payment_id);
   let state=await ledger(sql,key,task.payment_id);
   if(outcome(key,state).complete){complete=true;return outcome(key,state);}
   // Also preserve the legacy production-download store. Sending uses the exact
   // full mail order and previews saved in this job, never that reduced payload.
   if(key.stage==='order_completed')await saveProduction(key.provider,task.mail_order,task.production_attachments,task.payment_id);
   const [claimed]=await sql.query(`UPDATE ${tables[key.provider]} SET processing_until=now()+interval '4 minutes'
    WHERE merchant_order_id=$1 AND stage=$2 AND (processing_until IS NULL OR processing_until<now())
     AND (customer_sent=false OR (stage='order_completed' AND merchant_sent=false))
    RETURNING customer_sent,merchant_sent,processing_until::text AS lease`,[key.orderId,key.stage]);
   if(!claimed)return outcome(key,await ledger(sql,key,task.payment_id));
   mailLease=claimed.lease;state=claimed;
   for(const audience of ['customer',...(key.stage==='order_completed'?['merchant']:[])]){
    const field=audience+'_sent';if(state[field])continue;
    let result;
    try{
     result=audience==='customer'?await sendCustomer(task,key):
      await sendMerchant(task.mail_order,task.production_attachments,messageId(key,'merchant'));
    }catch(error){errorCode=String(error?.status||'delivery_failed');continue;}
    if(!result?.sent){errorCode='delivery_not_accepted';continue;}
    // Save each accepted recipient before attempting the next one. A merchant
    // rendering/SMTP failure must never make a successful customer mail retry.
    const recorded=await sql.query(`UPDATE ${tables[key.provider]} SET ${field}=true
     WHERE merchant_order_id=$1 AND stage=$2 AND processing_until=$3::timestamptz RETURNING ${field}`,
    [key.orderId,key.stage,mailLease]);
    if(!recorded.length)throw fail('Notification delivery lease changed.',409);
    state[field]=true;
   }
   complete=outcome(key,state).complete;
   return outcome(key,state);
  }catch(error){
   errorCode=String(error?.status||'notification_failed');
   console.error('[Order notification] pending retry',{provider:key.provider,stage:key.stage,status:Number(error?.status)||500});
   return outcome(key,await ledger(sql,key,task.payment_id).catch(()=>({})));
  }finally{
   if(mailLease)await sql.query(`UPDATE ${tables[key.provider]} SET processing_until=NULL
    WHERE merchant_order_id=$1 AND stage=$2 AND processing_until=$3::timestamptz`,[key.orderId,key.stage,mailLease]).catch(()=>{});
   await sql`UPDATE tsun_order_notifications SET lease=NULL,processing_until=NULL,
    completed_at=CASE WHEN ${complete} THEN now() ELSE NULL END,
    available_at=now()+interval '1 minute'*least(attempts*5,60),last_error=${errorCode}
    WHERE payment_provider=${key.provider} AND merchant_order_id=${key.orderId} AND stage=${key.stage} AND lease=${lease}`;
  }
 }

 function scheduleNotification(key){
  background(Promise.resolve().then(()=>processNotification(key)).catch(error=>{
   console.error('[Order notification] background retry required',{status:Number(error?.status)||500});
  }));
 }
 async function retryNotification(value){
  const key=notificationKey(value),sql=database();await ensureNotificationSchema(sql);
  const status=await getNotificationStatus(key,{sql});
  if(!status.queued||status.complete)return status;
  await sql`UPDATE tsun_order_notifications SET available_at=now()
   WHERE payment_provider=${key.provider} AND merchant_order_id=${key.orderId} AND stage=${key.stage} AND completed_at IS NULL`;
  scheduleNotification(key);return status;
 }
 async function retryPending({provider=null,limit=2}={}){
  if(provider!==null&&!Object.hasOwn(providers,provider))throw fail('Invalid notification provider.');
  const sql=database();await ensureNotificationSchema(sql);
  const jobs=await sql`SELECT payment_provider AS provider,merchant_order_id AS "orderId",stage FROM tsun_order_notifications
   WHERE completed_at IS NULL AND available_at<=now() AND (processing_until IS NULL OR processing_until<now())
    AND (${provider}::text IS NULL OR payment_provider=${provider})
   ORDER BY available_at,created_at LIMIT ${Math.min(2,Math.max(1,Number(limit)||2))}`;
  return Promise.all(jobs.map(processNotification));
 }
 async function submitNotification(args){
  const key=notificationKey({provider:args.provider,paymentId:args.paymentId,orderId:args.order?.id,stage:args.stage});
  if(args.action!==undefined&&!['status','retry'].includes(args.action))throw fail('Invalid notification action.');
  if(args.action&&key.stage!=='order_completed')throw fail('Notification action requires a completed order.');
  if(args.action){
   const status=await getNotificationStatus(key,{sql:args.sql||database()});
   if(args.action==='status'||status.complete)return status;
   if(status.queued)return retryNotification(key);
   if(!args.previews?.length||!args.attachments?.length)throw fail('notification_payload_required',409);
  }
  const saved=await enqueueNotification(args);scheduleNotification(saved);
  return getNotificationStatus({...saved,paymentId:args.paymentId},{sql:args.sql||database()});
 }
 return {ensureNotificationSchema,notificationInsertQuery,enqueueNotification,getNotificationStatus,
  processNotification,scheduleNotification,retryNotification,retryPending,submitNotification};
}

module.exports={...createNotificationService(),createNotificationService,notificationPayload};
