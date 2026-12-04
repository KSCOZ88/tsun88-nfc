'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const checkout=require('../server/airwallex-checkout');
const returns=require('../server/checkout-return');

process.env.VERCEL_ENV='production';
process.env.AIRWALLEX_API_KEY='synthetic-checkout-key';
process.env.AIRWALLEX_CLIENT_ID='synthetic-client';
process.env.AIRWALLEX_ACCOUNT_ID='acct_synthetic';
const order={id:'TS-UNIONPAY-TEST',customerEmail:'test@example.com',createdAt:'2020-01-01T00:00:00Z',items:[{decorItems:{front:[],back:[]}}]};

function attemptDatabase(clock,language=()=>undefined){
 const rows=new Map();
 const sql=async (strings,...values)=>{
  const query=strings.join('');
  if(query.includes('pg_advisory_xact_lock'))return [];
  if(query.includes("SELECT order_snapshot->>'language' AS language"))return [{language:language()}];
  if(query.includes('CREATE TABLE IF NOT EXISTS tsun_checkout_return_attempts'))return [];
  assert.match(query,/INSERT INTO tsun_checkout_return_attempts/);
  const key=JSON.stringify(values);
  if(!rows.has(key))rows.set(key,new Date(clock()).toISOString());
  return [{started_at:rows.get(key)}];
 };
 sql.transaction=async queries=>Promise.all(queries);
 return sql;
}
function provider(t){
 const requests=[];
 t.mock.method(global,'fetch',async (url,options={})=>{
  if(url.endsWith('/authentication/login'))return Response.json({token:'synthetic-token'});
  assert.equal(url,'https://api.airwallex.com/api/v1/checkout/checkout_sessions/create');
  const body=JSON.parse(options.body);
  requests.push(body);
  return Response.json({...body,id:'checkout_synthetic',status:'ACTIVE',url:'https://checkout.airwallex.com/synthetic'});
 });
 return requests;
}

test('new UnionPay sessions explicitly use the site English or Traditional Chinese locale',async t=>{
 let savedLanguage;
 const requests=provider(t),sql=attemptDatabase(()=>Date.now(),()=>savedLanguage);
 for(const [attempt,language,expected] of [[0,'en','en'],[1,'zh-Hant','zh-HK'],[2,'zh-HK','zh-HK'],[3,undefined,'en']]){
  savedLanguage=language;
  await checkout.createSession(checkout.configuration(),{}, {...order,language},attempt,sql);
  const created=requests.at(-1);
  assert.equal(created.locale,expected);
  assert.deepEqual(created.payment_options.payment_method_types,['card']);
  assert.deepEqual(created.payment_options.allowed_card_networks,['unionpay']);
  assert.equal(created.currency,'HKD');
 }
});

test('old orders receive fresh server return links and a retry preserves the exact provider payload',async t=>{
 let clock=Date.parse('2026-12-04T23:59:00Z');
 t.mock.method(Date,'now',()=>clock);
 const requests=provider(t),sql=attemptDatabase(()=>clock);
 const config=checkout.configuration();
 await checkout.createSession(config,{},order,0,sql);
 const target=new URL(requests[0].success_url);
 assert.equal(returns.verify(target.searchParams.get('checkout_token'),'airwallex',order.id).expires,clock+48*3600000);
 clock+=2*60000;
 await checkout.createSession(config,{}, {...order,createdAt:'2099-01-01T00:00:00Z',language:'zh-Hant'},0,sql);
 assert.deepEqual(requests[1],requests[0]);
 assert.equal(requests[0].back_url,requests[0].success_url);
});

test('an expired checkout attempt never creates a new provider link with an expired return URL',async t=>{
 const clock=Date.now(),sql=attemptDatabase(()=>clock-49*3600000);
 const requests=provider(t);
 await assert.rejects(checkout.createSession(checkout.configuration(),{},order,0,sql),{status:409,code:'CHECKOUT_ATTEMPT_EXPIRED'});
 assert.equal(requests.length,0);
});
