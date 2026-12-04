'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');

// Real service and SQL coordination, synthetic provider responses, and a small
// transactional SQL adapter. Unexpected SQL or network traffic fails the test.
function fixture(t){
  const values={VERCEL_ENV:'production',DATABASE_URL:'postgresql://unused@mock.invalid/test',
    PAYPAL_CLIENT_ID:'synthetic-client',PAYPAL_CLIENT_SECRET:'synthetic-secret'};
  const previousEnv=Object.fromEntries(Object.keys(values).map(key=>[key,process.env[key]]));
  Object.assign(process.env,values);
  const state={orders:new Map(),attempts:new Map(),locks:new Map(),stripe:new Map(),airwallex:new Map(),
    jobs:new Map(),returns:new Map(),outbox:new Set(),now:Date.now(),failNotification:false};
  const requests=[],background=[],scheduled=[],providerOrders=new Map(),createKeys=new Map();
  const hooks={get:null,capture:null};
  const copy=value=>structuredClone(value);
  const attemptKey=(id,n)=>id+':'+n;
  const matches=(row,id,attempt)=>row?.merchant_order_id===id&&row.provider==='paypal'&&row.attempt_id===attempt;
  const expired=lock=>lock.lease_until!=null&&lock.lease_until<state.now;
  function run(query,args){
    if(/^(CREATE TABLE|CREATE INDEX|ALTER TABLE)/.test(query))return [];
    if(query.startsWith('SELECT pg_advisory_xact_lock'))return [];
    if(query.startsWith('SELECT to_regclass'))return [{paypal:'tsun_paypal_orders',stripe:'tsun_stripe_orders',airwallex:'tsun_airwallex_orders'}];
    if(query.startsWith('SELECT * FROM tsun_payment_attempt_locks'))return state.locks.has(args[0])?[copy(state.locks.get(args[0]))]:[];
    if(query.startsWith('INSERT INTO tsun_payment_attempt_locks')){
      const [id,provider,attempt,flag]=args,old=state.locks.get(id);
      if(query.includes("VALUES (?,?,?,'paid')")){
        if(old)Object.assign(old,{state:'paid',operation_id:null,lease_until:null});
        else state.locks.set(id,{merchant_order_id:id,provider,attempt_id:attempt,state:'paid'});
        return [{merchant_order_id:id}];
      }
      if(query.includes('DO NOTHING')){
        if(!old)state.locks.set(id,{merchant_order_id:id,provider,attempt_id:attempt,state:flag,capture_started_at:null});
        return [];
      }
      if(old&&!(old.state==='retired'||(old.state==='active'&&!old.capture_started_at&&old.provider===provider&&(old.attempt_id===attempt||flag))))return [];
      const row={merchant_order_id:id,provider,attempt_id:attempt,state:'active',operation_id:null,lease_until:null,capture_started_at:null};
      state.locks.set(id,row);return [copy(row)];
    }
    if(query.startsWith('UPDATE tsun_payment_attempt_locks SET state=?')){
      const [kind,operation,id,attempt]=args,row=state.locks.get(id);
      if(!matches(row,id,attempt)||row.capture_started_at||!(row.state==='active'||(['checking_capture','retiring'].includes(row.state)&&expired(row))))return [];
      Object.assign(row,{state:kind,operation_id:operation,lease_until:state.now+60000});return [copy(row)];
    }
    if(query.startsWith("UPDATE tsun_payment_attempt_locks SET state='capturing'")){
      const [id,attempt,operation]=args,row=state.locks.get(id);
      if(!matches(row,id,attempt)||row.state!=='checking_capture'||row.operation_id!==operation||!(row.lease_until>state.now)||row.capture_started_at)return [];
      Object.assign(row,{state:'capturing',capture_started_at:state.now,lease_until:null});return [{merchant_order_id:id}];
    }
    if(query.startsWith("UPDATE tsun_payment_attempt_locks SET state='active'")){
      const [id,attempt,operation]=args,row=state.locks.get(id);
      if(matches(row,id,attempt)&&['checking_capture','retiring'].includes(row.state)&&!row.capture_started_at&&
          (query.includes('lease_until<now()')?expired(row):row.operation_id===operation))Object.assign(row,{state:'active',operation_id:null,lease_until:null});
      return [];
    }
    if(query.startsWith("UPDATE tsun_payment_attempt_locks SET state='uncertain'")){
      const [id,attempt,operation]=args,row=state.locks.get(id);
      if(matches(row,id,attempt)&&row.state==='capturing'&&row.operation_id===operation)Object.assign(row,{state:'uncertain',lease_until:null});
      return [];
    }
    if(query.startsWith("UPDATE tsun_payment_attempt_locks SET state='retired'")){
      const [id,provider,attempt]=args,row=state.locks.get(id);
      if(row?.provider!==provider||row.attempt_id!==attempt||row.state!=='active'||row.capture_started_at)return [];
      Object.assign(row,{state:'retired',operation_id:null,lease_until:null});return [{merchant_order_id:id}];
    }
    if(query.startsWith('UPDATE tsun_payment_attempt_locks SET updated_at='))return [];
    if(query.startsWith('SELECT * FROM tsun_paypal_orders WHERE merchant_order_id='))return state.orders.has(args[0])?[copy(state.orders.get(args[0]))]:[];
    if(query.startsWith('INSERT INTO tsun_paypal_orders')){
      const [id,email,amount,digest,snapshot,attempt]=args;
      if(!state.orders.has(id))state.orders.set(id,{merchant_order_id:id,email,amount_cents:amount,order_digest:digest,
        order_snapshot:JSON.parse(snapshot),checkout_attempt:attempt,paypal_order_id:null,payment_status:'pending',capture_id:null});
      return [];
    }
    if(query.startsWith('INSERT INTO tsun_paypal_attempts')){
      const [id,attempt,paypalId,locale,status]=args,key=attemptKey(id,attempt);
      if(!state.attempts.has(key))state.attempts.set(key,{merchant_order_id:id,checkout_attempt:attempt,paypal_order_id:paypalId,checkout_locale:locale,state:status});
      return [];
    }
    if(query.startsWith('SELECT * FROM tsun_paypal_attempts')){
      const [id,identity]=args;
      const row=query.includes('checkout_attempt=')?state.attempts.get(attemptKey(id,identity)):
        [...state.attempts.values()].find(item=>item.merchant_order_id===id&&item.paypal_order_id===identity);
      return row?[copy(row)]:[];
    }
    if(query.startsWith("UPDATE tsun_paypal_orders SET paypal_order_id=NULL,payment_status='pending'")){
      const [id,attempt]=args,row=state.orders.get(id);
      if(row?.payment_status==='retired'&&row.checkout_attempt===attempt)Object.assign(row,{paypal_order_id:null,payment_status:'pending',checkout_attempt:attempt+1});
      return [];
    }
    if(query.startsWith('UPDATE tsun_paypal_orders SET paypal_order_id=')){
      const [paypalId,id,attempt]=args,row=state.orders.get(id);
      if(!row||row.checkout_attempt!==attempt||row.payment_status!=='pending'||(row.paypal_order_id&&row.paypal_order_id!==paypalId))return [];
      row.paypal_order_id=paypalId;return [copy(row)];
    }
    if(query.startsWith('UPDATE tsun_paypal_attempts SET paypal_order_id=')){
      const [paypalId,id,attempt]=args,row=state.attempts.get(attemptKey(id,attempt));
      if(!row||!['creating','active'].includes(row.state)||(row.paypal_order_id&&row.paypal_order_id!==paypalId))return [];
      Object.assign(row,{paypal_order_id:paypalId,state:'active'});return [{paypal_order_id:paypalId}];
    }
    if(query.startsWith('WITH paid AS')){
      const [captureId,id,paypalId,attempt]=args,row=state.orders.get(id),saved=state.attempts.get(attemptKey(id,attempt));
      if(!row||row.paypal_order_id!==paypalId||row.checkout_attempt!==attempt||row.payment_status==='retired'||
          (row.capture_id&&row.capture_id!==captureId)||saved?.state==='retired'||saved?.paypal_order_id!==paypalId){
        throw Object.assign(new Error('synthetic paid assertion failure'),{code:'23502'});
      }
      Object.assign(row,{payment_status:'paid',capture_id:captureId,paid_at:row.paid_at||state.now});saved.state='paid';return [copy(row)];
    }
    if(query.startsWith('INSERT INTO tsun_production_outbox')){if(args.at(-1))state.outbox.add(args[1]);return [];}
    if(query.startsWith('INSERT INTO test_notification_job')){
      if(state.failNotification)throw Object.assign(new Error('synthetic transaction failure'),{code:'23502'});
      const [id,paymentId,stage,payload]=args,key=id+':'+stage;
      if(!state.jobs.has(key))state.jobs.set(key,{id,paymentId,stage,order:JSON.parse(payload)});
      return [{provider:'paypal',orderId:id,stage}];
    }
    if(query.startsWith('INSERT INTO tsun_checkout_return_attempts')){
      const key=args.join('|');if(!state.returns.has(key))state.returns.set(key,new Date(state.now).toISOString());
      return [{started_at:state.returns.get(key)}];
    }
    if(query.startsWith('WITH gate AS')||query.startsWith('WITH declined_gate AS')){
      const [id,attempt,operation,paypalId]=args,lock=state.locks.get(id),row=state.orders.get(id);
      const saved=state.attempts.get(attemptKey(id,row?.checkout_attempt));
      const declined=query.startsWith('WITH declined_gate AS');
      const operationMatches=declined?lock?.state==='capturing'&&Boolean(lock.capture_started_at):lock?.state==='retiring'&&lock.lease_until>state.now&&!lock.capture_started_at;
      if(!matches(lock,id,attempt)||!operationMatches||lock.operation_id!==operation||
          row?.paypal_order_id!==paypalId||row.payment_status==='paid'||saved?.paypal_order_id!==paypalId)return [];
      Object.assign(lock,{state:'retired',operation_id:null,lease_until:null});saved.state='retired';row.payment_status='retired';return [{merchant_order_id:id}];
    }
    if(query.startsWith('SELECT o.* FROM tsun_payment_attempt_locks')){
      const [only,,limit]=args;
      return [...state.locks.values()].filter(lock=>lock.provider==='paypal'&&['capturing','uncertain'].includes(lock.state)&&lock.capture_started_at)
        .map(lock=>state.orders.get(lock.merchant_order_id)).filter(row=>row&&row.paypal_order_id&&row.payment_status!=='retired'&&(!only||row.merchant_order_id===only)).slice(0,limit).map(copy);
    }
    throw new Error('Unexpected SQL: '+query);
  }
  const sql=(parts,...args)=>{
    const query=parts.join('?').replace(/\s+/g,' ').trim();
    return {run:()=>run(query,args),then(resolve,reject){return Promise.resolve().then(()=>run(query,args)).then(resolve,reject);},
      catch(reject){return this.then(value=>value,reject);}};
  };
  sql.query=async(query,args)=>{
    const table=/FROM (tsun_\w+) o/.exec(query)?.[1];
    const map={tsun_paypal_orders:state.orders,tsun_stripe_orders:state.stripe,tsun_airwallex_orders:state.airwallex}[table];
    if(!map)throw new Error('Unexpected raw SQL: '+query);
    return map.has(args[0])?[{data:copy(map.get(args[0]))}]:[];
  };
  sql.transaction=async queries=>{
    const snapshot=copy(state);
    try{return queries.map(query=>query.run());}catch(error){
      Object.assign(state,snapshot);throw error;
    }
  };
  const preserved=new Map();
  function replace(name,exports){
    const path=require.resolve(name);if(!preserved.has(path))preserved.set(path,require.cache[path]);
    require.cache[path]={id:path,filename:path,loaded:true,exports};return path;
  }
  replace('@neondatabase/serverless',{neon:()=>sql});
  replace('../server/production-queue',{ensureProductionQueue:async()=>{},scheduleProductionSync:()=>{}});
  replace('../server/order-notifications',{
    ensureNotificationSchema:async()=>{},
    notificationInsertQuery:(db,{order,paymentId,stage})=>db`INSERT INTO test_notification_job (id,payment_id,stage,payload)
      VALUES (${order.id},${paymentId},${stage},${JSON.stringify(order)})`,
    scheduleNotification:key=>scheduled.push(key)
  });
  replace('@vercel/functions',{waitUntil:promise=>background.push(promise)});
  const fresh=name=>{const path=require.resolve(name);if(!preserved.has(path))preserved.set(path,require.cache[path]);delete require.cache[path];return require(path);};
  const locks=fresh('../server/payment-attempt-lock');
  const returns=fresh('../server/checkout-return');
  const service=fresh('../server/paypal-orders');
  t.mock.method(global,'fetch',async(url,options={})=>{
    assert.ok(url.startsWith('https://api-m.paypal.com/'),'Only the mocked PayPal API is permitted');
    requests.push({url,method:options.method||'GET',options});
    if(url.endsWith('/v1/oauth2/token'))return Response.json({access_token:'synthetic-access',expires_in:3600});
    if(url.endsWith('/v2/checkout/orders')){
      assert.equal(options.method,'POST');
      const key=options.headers['PayPal-Request-Id'];
      if(createKeys.has(key))return Response.json(providerOrders.get(createKeys.get(key)));
      const body=JSON.parse(options.body),id='PAYPAL'+String(createKeys.size+1).padStart(10,'0');
      const data={id,status:'CREATED',purchase_units:body.purchase_units,links:[{rel:'approve',href:'https://www.paypal.com/checkoutnow?token='+id}]};
      providerOrders.set(id,data);createKeys.set(key,id);return Response.json(data);
    }
    const id=/\/orders\/([A-Z0-9]+)/.exec(url)?.[1],remote=providerOrders.get(id);
    assert.ok(remote,'The provider order must exist');
    if(url.endsWith('/capture')){
      assert.equal(options.method,'POST');
      if(hooks.capture)return hooks.capture(remote,options);
      completed(remote);return Response.json(remote);
    }
    assert.equal(options.method,'GET');
    if(hooks.get)await hooks.get(remote,options);
    return Response.json(remote);
  });
  t.after(async()=>{
    await Promise.allSettled(background);
    for(const [path,entry] of preserved){if(entry)require.cache[path]=entry;else delete require.cache[path];}
    for(const [name,value] of Object.entries(previousEnv)){if(value===undefined)delete process.env[name];else process.env[name]=value;}
  });
  const captures=()=>requests.filter(call=>call.url.endsWith('/capture'));
  const creates=()=>requests.filter(call=>call.url.endsWith('/v2/checkout/orders'));
  const credentials=result=>({paymentToken:result.paymentToken});
  async function start(order=draft()){
    const created=await service.create({headers:{origin:'https://www.8tsun8.com'}},order,'en-HK');
    return {order,created,credentials:credentials(created),remote:providerOrders.get(created.id)};
  }
  return {state,sql,service,locks,returns,hooks,requests,background,scheduled,providerOrders,captures,creates,start,
    flush:()=>Promise.allSettled(background)};
}
function draft(id='PAYPAL-TEST-ORDER'){return {id,createdAt:'2020-01-01T00:00:00.000Z',customerEmail:'buyer@example.com',language:'en',items:[{petName:'Mock',decorItems:{front:[{}],back:[]}}]};}
function completed(remote){
  remote.status='COMPLETED';remote.purchase_units[0].payments={captures:[{id:'CAPTURE'+remote.id,status:'COMPLETED',amount:{currency_code:'HKD',value:'302.00'}}]};
}
function deferred(){let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};}

test('new checkout has fixed authoritative HKD pricing, attempt credential and a fresh server-timed return',async t=>{
  const env=fixture(t),{order,created}=await env.start();
  assert.equal(created.totalCents,30200);assert.match(created.paymentToken,/^[a-f0-9]{64}$/);
  const body=JSON.parse(env.creates()[0].options.body);
  assert.equal(body.intent,'CAPTURE');assert.equal(body.purchase_units[0].amount.value,'302.00');
  assert.equal(body.purchase_units[0].amount.currency_code,'HKD');
  const url=new URL(body.payment_source.paypal.experience_context.return_url);
  assert.equal(env.returns.verify(url.searchParams.get('checkout_token'),'paypal',order.id).orderId,order.id);
  assert.equal(env.state.locks.get(order.id).state,'active');assert.equal(env.captures().length,0);
});

test('status is truly read-only at PayPal: APPROVED exposes explicit completion, never captures or retires',async t=>{
  const env=fixture(t),{order,created,credentials,remote}=await env.start();remote.status='APPROVED';remote.links=[];
  const status=await env.service.status(order.id,created.id,credentials);
  assert.equal(status.status,'APPROVED');assert.equal(status.canCapture,true);assert.equal(status.canResume,false);assert.equal(status.canRetire,false);
  await assert.rejects(()=>env.service.retire(order.id,created.id,credentials),{status:409});
  assert.equal(env.captures().length,0);assert.equal(env.state.locks.get(order.id).state,'active');
  assert.equal(env.state.jobs.size,0);assert.equal('order_snapshot' in status,false);
});

test('retiring CREATED preserves the old attempt, allows another provider and permanently rejects its old capture',async t=>{
  const env=fixture(t),{order,created,credentials}=await env.start();
  assert.equal((await env.service.retire(order.id,created.id,credentials)).retired,true);
  assert.equal(env.state.orders.get(order.id).paypal_order_id,created.id,'historical pointer is retained until a new attempt exists');
  const stripe={orderId:order.id,provider:'stripe',attemptId:'stripe:1'};
  await env.locks.claimPaymentAttempt(env.sql,stripe);
  await assert.rejects(()=>env.service.capture(order.id,created.id,credentials),{status:409});
  await assert.rejects(()=>env.service.create({headers:{}},order,'en-HK'),{status:409});
  await env.locks.releasePaymentAttempt(env.sql,stripe);
  const next=await env.service.create({headers:{}},order,'en-HK');
  assert.notEqual(next.id,created.id);assert.notEqual(next.paymentToken,created.paymentToken);
  assert.equal(env.state.attempts.get(order.id+':1').state,'retired');
  assert.equal((await env.service.status(order.id,created.id,credentials)).retired,true);
  await assert.rejects(()=>env.service.capture(order.id,created.id,credentials),{status:409});
  assert.equal(env.captures().length,0);
});

test('retirement wins the concurrent capture race before provider approval',async t=>{
  const env=fixture(t),{order,created,credentials,remote}=await env.start(),entered=deferred(),release=deferred();
  env.hooks.get=async()=>{entered.resolve();await release.promise;};
  const retiring=env.service.retire(order.id,created.id,credentials);await entered.promise;
  await assert.rejects(()=>env.service.capture(order.id,created.id,credentials),{status:409});
  release.resolve();assert.equal((await retiring).retired,true);
  remote.status='APPROVED';await assert.rejects(()=>env.service.capture(order.id,created.id,credentials),{status:409});
  assert.equal(env.captures().length,0);
});

test('capture wins the concurrent retirement race and double clicks produce only one provider capture',async t=>{
  const env=fixture(t),{order,created,credentials,remote}=await env.start(),entered=deferred(),release=deferred();remote.status='APPROVED';
  env.hooks.capture=async data=>{entered.resolve();await release.promise;completed(data);return Response.json(data);};
  const payment=env.service.capture(order.id,created.id,credentials);await entered.promise;
  await assert.rejects(()=>env.service.capture(order.id,created.id,credentials),{status:409});
  await assert.rejects(()=>env.service.retire(order.id,created.id,credentials),{status:409});
  release.resolve();assert.equal((await payment).paid,true);
  assert.equal(env.captures().length,1);assert.equal(env.state.jobs.size,1);assert.equal(env.state.locks.get(order.id).state,'paid');
  await env.service.status(order.id,created.id,credentials);
  assert.equal(env.captures().length,1);assert.equal(env.state.jobs.size,1);
});

test('capture timeout remains uncertain even after a lease expires; reconciliation only GETs and atomically restores paid + receipt',async t=>{
  const env=fixture(t),{order,created,credentials,remote}=await env.start();remote.status='APPROVED';
  env.hooks.capture=async()=>{throw new Error('synthetic timeout');};
  await assert.rejects(()=>env.service.capture(order.id,created.id,credentials),{status:503});await env.flush();
  assert.equal(env.state.locks.get(order.id).state,'uncertain');
  env.state.now+=3600000;
  const status=await env.service.status(order.id,created.id,credentials);
  assert.equal(status.canRetire,false);assert.equal(status.canCapture,false);
  await assert.rejects(()=>env.service.retire(order.id,created.id,credentials),{status:409});
  await assert.rejects(()=>env.locks.claimPaymentAttempt(env.sql,{orderId:order.id,provider:'stripe',attemptId:'stripe:1'}),{status:409});
  completed(remote);const recovered=await env.service.reconcilePending();
  assert.equal(recovered.paid,1);assert.equal(env.captures().length,1);
  assert.equal(env.state.orders.get(order.id).payment_status,'paid');assert.equal(env.state.jobs.size,1);
  assert.equal(env.state.jobs.values().next().value.order.paidAmountCents,30200);
});

test('a notification insert failure rolls back paid state while durable capture uncertainty survives for read-only retry',async t=>{
  const env=fixture(t),{order,created,credentials,remote}=await env.start();remote.status='APPROVED';env.state.failNotification=true;
  await assert.rejects(()=>env.service.capture(order.id,created.id,credentials),/synthetic transaction failure/);await env.flush();
  assert.equal(env.state.orders.get(order.id).payment_status,'pending');assert.equal(env.state.jobs.size,0);
  assert.equal(env.state.locks.get(order.id).state,'uncertain');assert.equal(env.scheduled.length,0);
  env.state.failNotification=false;
  assert.equal((await env.service.reconcilePending()).paid,1);
  assert.equal(env.state.orders.get(order.id).payment_status,'paid');assert.equal(env.state.jobs.size,1);assert.equal(env.captures().length,1);
});

test('a concurrent pointer mismatch makes the paid assertion fail before any receipt or paid lock can commit',async t=>{
  const env=fixture(t),{order,created,credentials,remote}=await env.start();remote.status='APPROVED';
  env.hooks.capture=async data=>{
    completed(data);
    // Simulate a corrupted/legacy concurrent writer outside the new state
    // machine. A stale successful capture must not create an unrelated receipt.
    env.state.orders.get(order.id).paypal_order_id='OTHERPAYPAL12345';
    return Response.json(data);
  };
  await assert.rejects(()=>env.service.capture(order.id,created.id,credentials),/paid assertion failure/);await env.flush();
  assert.equal(env.state.orders.get(order.id).payment_status,'pending');assert.equal(env.state.jobs.size,0);
  assert.equal(env.state.locks.get(order.id).state,'uncertain');assert.equal(env.scheduled.length,0);
});

test('new endpoints require a bound credential; signed return capabilities still recover old checkouts',async t=>{
  const env=fixture(t),{order,created,remote}=await env.start();remote.status='APPROVED';
  const before=env.requests.length;
  for(const method of ['status','retire','capture'])await assert.rejects(()=>env.service[method](order.id,created.id,{}),{status:401});
  assert.equal(env.requests.length,before);
  const checkoutToken=env.returns.issue('paypal',order.id);
  assert.equal((await env.service.status(order.id,created.id,{checkoutToken})).status,'APPROVED');
  await assert.rejects(()=>env.service.status(order.id,created.id,{checkoutToken:env.returns.issue('paypal','ANOTHER-ORDER')}),{status:401});
  assert.equal(env.captures().length,0);
});

test('legacy resumeOnly upgrades an existing matching order, handles APPROVED without a link, and never creates or captures',async t=>{
  const env=fixture(t),{order,created,remote}=await env.start();remote.status='APPROVED';remote.links=[];
  const result=await env.service.create({headers:{}},{...order,paypalOrderId:created.id},'zh-HK',{resumeOnly:true});
  assert.equal(result.id,created.id);assert.equal(result.canCapture,true);assert.equal(result.paymentToken,created.paymentToken);
  await assert.rejects(()=>env.service.create({headers:{}},{...order,customerEmail:'other@example.com'},'en-HK',{resumeOnly:true}),{status:409});
  await assert.rejects(()=>env.service.create({headers:{}},draft('MISSING-ORDER'),'en-HK',{resumeOnly:true}),{status:404});
  assert.equal(env.creates().length,1);assert.equal(env.captures().length,0);
});

test('legacy Stripe/Airwallex records prevent a fresh PayPal checkout before any provider request',async t=>{
  const env=fixture(t);
  for(const provider of ['stripe','airwallex']){
    const order=draft('LEGACY-'+provider.toUpperCase());
    env.state[provider].set(order.id,{merchant_order_id:order.id,status:'pending',
      ...(provider==='stripe'?{stripe_session_id:'cs_live_existing',checkout_attempt:2}:{payment_link_id:'int_existing',fps_attempt:3})});
    await assert.rejects(()=>env.service.create({headers:{}},order,'en-HK'),{status:409});
    assert.equal(env.state.orders.has(order.id),false);assert.equal(env.state.locks.get(order.id).provider,provider);
  }
  assert.equal(env.requests.length,0);
});

test('multiple legacy active providers fail closed and an old release cannot unlock a newer Stripe attempt',async t=>{
  const env=fixture(t),id='CONFLICT-ORDER';
  env.state.stripe.set(id,{merchant_order_id:id,status:'pending',stripe_session_id:'cs_live_legacy',checkout_attempt:1});
  env.state.airwallex.set(id,{merchant_order_id:id,status:'pending',payment_link_id:'int_legacy',fps_attempt:0});
  await assert.rejects(()=>env.locks.assertPaymentProviderAvailable(env.sql,{orderId:id,provider:'paypal'}),{status:409});
  assert.equal(env.state.locks.get(id).state,'uncertain');
  const old={orderId:'NEW-STRIPE',provider:'stripe',attemptId:'stripe:1'},next={...old,attemptId:'stripe:2'};
  await env.locks.claimPaymentAttempt(env.sql,old);await env.locks.releasePaymentAttempt(env.sql,old);await env.locks.claimPaymentAttempt(env.sql,next);
  assert.equal((await env.locks.releasePaymentAttempt(env.sql,old)).released,false);
  assert.equal(env.state.locks.get(next.orderId).attempt_id,next.attemptId);assert.equal(env.state.locks.get(next.orderId).state,'active');
});

test('only pre-capture read leases can expire; the stale worker cannot start capture after another operation wins',async t=>{
  const env=fixture(t),{order}=await env.start(),identity={orderId:order.id,provider:'paypal',attemptId:'paypal:1'};
  const stale=await env.locks.beginPaypalOperation(env.sql,identity,'checking_capture');
  env.state.now+=61000;
  const current=await env.locks.beginPaypalOperation(env.sql,identity,'retiring');
  await assert.rejects(()=>env.locks.startPaypalCapture(env.sql,stale),{status:409});
  await env.locks.releasePaypalOperation(env.sql,stale);
  assert.equal(env.state.locks.get(order.id).operation_id,current.operationId);
  assert.equal(env.captures().length,0);
});

test('COMPLETED alone and a mismatched capture never unlock fulfillment or receipt delivery',async t=>{
  const env=fixture(t),{order,created,credentials,remote}=await env.start();completed(remote);
  remote.purchase_units[0].payments.captures[0].amount.currency_code='USD';
  const result=await env.service.status(order.id,created.id,credentials);
  assert.equal(result.paid,false);assert.equal(result.canRetire,false);assert.equal(result.status,'PROCESSING');
  assert.equal(env.state.orders.get(order.id).payment_status,'pending');assert.equal(env.state.jobs.size,0);
  assert.equal(env.captures().length,0);
});

test('a definite 422 INSTRUMENT_DECLINED plus one verified unpaid unit retires only that capture attempt',async t=>{
  const env=fixture(t),{order,created,credentials,remote}=await env.start();remote.status='APPROVED';
  env.hooks.capture=async()=>Response.json({name:'UNPROCESSABLE_ENTITY',details:[{issue:'INSTRUMENT_DECLINED'}]},{status:422});
  const result=await env.service.capture(order.id,created.id,credentials);
  assert.equal(result.retired,true);assert.equal(result.reason,'INSTRUMENT_DECLINED');assert.equal(result.paid,false);
  assert.equal(env.state.orders.get(order.id).payment_status,'retired');assert.equal(env.state.jobs.size,0);
  await env.locks.claimPaymentAttempt(env.sql,{orderId:order.id,provider:'stripe',attemptId:'stripe:1'});
  await assert.rejects(()=>env.service.capture(order.id,created.id,credentials),{status:409});assert.equal(env.captures().length,1);
});

test('even INSTRUMENT_DECLINED cannot retire a unit whose follow-up GET reports a pending capture',async t=>{
  const env=fixture(t),{order,created,credentials,remote}=await env.start();remote.status='APPROVED';
  env.hooks.capture=async()=>{
    remote.purchase_units[0].payments={captures:[{id:'PENDING123',status:'PENDING',amount:{currency_code:'HKD',value:'302.00'}}]};
    return Response.json({name:'UNPROCESSABLE_ENTITY',details:[{issue:'INSTRUMENT_DECLINED'}]},{status:422});
  };
  await assert.rejects(()=>env.service.capture(order.id,created.id,credentials),{status:422});await env.flush();
  assert.equal(env.state.locks.get(order.id).state,'uncertain');assert.equal(env.state.orders.get(order.id).payment_status,'pending');
  await assert.rejects(()=>env.locks.claimPaymentAttempt(env.sql,{orderId:order.id,provider:'stripe',attemptId:'stripe:1'}),{status:409});
  assert.equal(env.state.jobs.size,0);assert.equal(env.captures().length,1);
});
