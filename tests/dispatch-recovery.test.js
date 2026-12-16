'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {readFileSync}=require('node:fs');
const view=require('../server/parcel-view.js');
// Keep production storage, assets and SMTP outside this test.
const box={};
new Function('module','require',readFileSync(require.resolve('../server/dispatch.js'),'utf8'))(box,name=>{
 if(name==='./order-review')return {loadImage:async()=>null};
 if(name==='./paid-production-assets')return {};
 if(name==='./parcel-view')return view;
 return require(name);
});
const {saveDispatch,annotate}=box.exports;
const original={carrier:'SF Express',number:'SF00042',stage:4};
function fixture(){
 let time=30000;
 const db=new DatabaseSync(':memory:');
 db.function('clock_timestamp',()=>time);
 db.exec(`attach database ':memory:' as tsun_hub;
 create table tsun_hub.shipping(oid text primary key,stage integer,carrier text,tracking text,stamp integer default(clock_timestamp()));
 create table tsun_hub.parcel_events(oid text,stage integer,stamp integer);
 create table tsun_hub.parcel_mail(oid text not null,fingerprint text not null,status text not null check(status in ('sending','sent','failed')),started integer not null default(clock_timestamp()),primary key(oid,fingerprint))`);
 // SQLite writes are serialized. Only translate PostgreSQL-specific time
 // expressions and row lock syntax, and retain all conditional update logic.
 function sql(parts,...args){
  const source=parts.join('?').replaceAll('extract(epoch from started)::text','cast(started as text)')
   .replaceAll('extract(epoch from clock_timestamp()-started)','(clock_timestamp()-started)')
   .replace(' for update','');
  const run=()=>db.prepare(source).all(...args.map(a=>typeof a==='boolean'?Number(a):a));
  return {run,then(resolve,reject){try{resolve(run())}catch(e){reject(e)}}};
 }
 sql.transaction=async batch=>{db.exec('begin');try{const rows=batch.map(q=>q.run());db.exec('commit');return rows}catch(e){db.exec('rollback');throw e}};
 const sent=[];
 const id='DEMO-TEST';
 const save=(opts={})=>saveDispatch({id,d:original,email:'sample@example.invalid',language:'en',sql,send:async(m,k)=>{sent.push([m,k]);return {sent:true}},...opts});
 const read=async (admin=true,order={...original})=>{await annotate(sql,id,order,admin);return order};
 const shift=x=>{time+=x};
 const stuck=async()=>{
  await save();
  sent.length=0;
  db.exec("update tsun_hub.parcel_mail set status='sending'");
  return {action:'resend',attempt:String(time)};
 };
 return {save,read,shift,stuck,sent,db};
}
test('normal save and explicit failed retry send once per parcel',async()=>{
 const f=fixture();
 await Promise.all([f.save(),f.save(),f.save()]);
 await f.save({retry:true});
 assert.equal(f.sent.length,1);
 assert.equal((await f.read()).notice,'sent');
 const d={...original,number:'SF002',carrier:'SF'};
 await f.save({d,send:async()=>({sent:false})});
 assert.equal((await f.read(true,{...d})).notice,'failed');
 await f.save({d});
 assert.equal(f.sent.length,1);
 await f.save({d,retry:true});
 assert.equal(f.sent.length,2);
});
test('only a merchant sees a stale attempt, normal saves cannot resend',async()=>{
 const f=fixture(),retry=await f.stuck();
 f.shift(299);
 await f.save({retry});
 assert.equal((await f.read()).notice,'sending');
 f.shift(1);
 const stale=await f.read();
 assert.equal(stale.notice,'unconfirmed');
 assert.equal(stale.noticeAttempt,retry.attempt);
 const user=await f.read(false);
 assert.equal(user.notice,undefined);assert.equal(user.noticeAttempt,undefined);
 await f.save();await f.save({retry:true});await f.save({retry:{...retry,attempt:'wrong'}});
 assert.equal(f.sent.length,0);
 await Promise.all([f.save({retry}),f.save({retry})]);
 assert.equal(f.sent.length,1);assert.equal((await f.read()).notice,'sent');
 f.shift(600);await f.save({retry});assert.equal(f.sent.length,1);
});
test('merchant verification marks sent without sending or changing shipping',async()=>{
 const f=fixture(),retry=await f.stuck();
 f.shift(301);
 await f.save({retry:{...retry,action:'verified'}});
 assert.equal((await f.read()).notice,'sent');
 assert.equal(f.db.prepare('select stamp from tsun_hub.shipping').get().stamp,30000);
 await f.save({retry});assert.equal(f.sent.length,0);
});
test('a stale tab cannot roll back a delivery or send for replaced tracking details',async()=>{
 for(const d of [{...original,stage:5},{...original,number:'A02'}]){
  const f=fixture(),retry=await f.stuck();f.shift(330);
  await f.save({d});f.sent.length=0;
  await f.save({retry});
  assert.equal(f.sent.length,0);
  const row=f.db.prepare('select * from tsun_hub.shipping').get();
  assert.equal(row.tracking,d.number);assert.equal(row.stage,d.stage);
 }
});
test('a late failed attempt cannot overwrite a newer success',async()=>{
 const f=fixture();
 let release;
 const waiting=new Promise(resolve=>release=resolve);
 let ready;
 const start=new Promise(resolve=>ready=resolve);
 const old=f.save({send:async()=>{ready();await waiting;return {sent:false}}});
 await start;f.shift(320);
 const retry={action:'resend',attempt:(await f.read()).noticeAttempt};
 await f.save({retry,language:'zh-Hant'});
 release();await old;
 assert.equal((await f.read()).notice,'sent');
 assert.equal(f.sent.length,1);
 assert.match(f.sent[0][0].subject,/已寄出/);
});
