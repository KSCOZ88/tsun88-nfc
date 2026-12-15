'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {makeMessage}=require('../server/scan-card');

// Exercise the real HTTP handler and mail composition without any database,
// SMTP or map service connection. The fake ledger enforces receipt uniqueness,
// retry backoff and the open-before-location dependency used in production.
function harness(options={}) {
  let now=Date.now(),lease=0;
  const records=new Map(),queries=[],sent=[],images=[];
  const identity=(visit,slug,kind)=>[visit,slug,kind].join('|');
  const owner=options.owner===null?null:{pet:'Test pet',lang:options.lang||'en',email:'owner@example.test'};
  async function sql(parts,...values) {
    const query=parts.join('?').replace(/\s+/g,' ').trim();
    queries.push(query);
    if(query.startsWith('select * from tsun_scan.owner_for')) return owner?[{...owner}]:[];
    if(query.startsWith('select tsun_scan.record')) {
      const [visit,slug,kind,recipient,message]=values,key=identity(visit,slug,kind);
      if(records.has(key)) return [{ok:true}];
      if(kind==='location'&&!records.has(identity(visit,slug,'open'))) return [{ok:false}];
      records.set(key,{visit,slug,kind,recipient,mail:JSON.parse(message),
        delivered:false,attempts:0,next_attempt:now,created_at:now});
      return [{ok:true}];
    }
    if(query.startsWith('with candidate')) {
      const [filterVisit,,slug,kind]=values;
      const row=[...records.values()].find(row=>!row.delivered&&row.next_attempt<=now&&
        (!filterVisit||(row.visit===filterVisit&&row.slug===slug&&row.kind===kind))&&
        (row.kind==='open'||records.get(identity(row.visit,row.slug,'open'))?.delivered));
      if(!row) return [];
      row.lease='lease-'+(++lease);row.attempts++;row.next_attempt=now+120000;
      return [{...row}];
    }
    if(query.startsWith('update tsun_scan.events')) {
      const [visit,slug,kind,currentLease]=values,row=records.get(identity(visit,slug,kind));
      if(row?.lease!==currentLease) return [];
      row.lease=null;
      if(query.includes('set delivered=true')) {
        row.delivered=true;row.mail=null;row.recipient=null;
      } else row.next_attempt=now+10000*Math.min(row.attempts,30);
      return [];
    }
    if(query.startsWith('select delivered from tsun_scan.events')) {
      const row=records.get(identity(...values));return row?[{delivered:row.delivered}]:[];
    }
    throw new Error('Unexpected test query: '+query);
  }
  const module={exports:{}};
  const sandbox={module,exports:module.exports,Date:class extends Date {static now(){return now;}},
    process:{env:{VERCEL_ENV:options.env||'production',PROFILE_SCAN_DATABASE_URL:'mock://only'}},
    console:{info(){},warn(){},error(){}},
    require(name){
      if(name==='./postgres') return {postgres:()=>sql};
      if(name==='./gmail-mailer') return {GMAIL_ADDRESS:'preview@example.test',sendGmail:async(mail,id)=>{
        sent.push({mail:JSON.parse(JSON.stringify(mail)),id});
        return {sent:options.accept?options.accept(sent.length,mail):true};
      }};
      if(name==='./scan-card') return {makeMessage};
      if(name==='./scan-images') return {
        portrait:async()=>{images.push('portrait');return null;},
        thumbnail:async()=>{images.push('thumbnail');return null;}
      };
      throw new Error('Unexpected test dependency: '+name);
    }};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../server/profile-scan-alerts.js'),'utf8'),sandbox);
  const visit='12345678-1234-4234-8234-123456789abc';
  const slug=options.env==='preview'?'8F88C0FFEE88':'ABCDEF012345';
  const position=()=>({latitude:22.28012,longitude:114.18913,accuracy:12.4,timestamp:now});
  async function request(kind,extra={},headers={}) {
    const req={method:'POST',headers:{host:'www.example.test',origin:'https://www.example.test',
      'content-type':'application/json',...headers},body:{visit,slug,kind,zone:'Asia/Hong_Kong',...extra}};
    const response={statusCode:200,headers:{},setHeader(key,value){this.headers[key]=value;},
      status(code){this.statusCode=code;return this;},json(body){this.body=JSON.parse(JSON.stringify(body));return this;}};
    await module.exports.handler(req,response);return response;
  }
  return {request,position,records,sent,images,queries,advance(ms){now+=ms;}};
}

test('profile open sends one owner notice without a map; allowed location sends the second owner email',async()=>{
  const h=harness(),point=h.position();
  const opened=await h.request('open');
  assert.equal(opened.statusCode,200);assert.equal(opened.body.delivered,true);
  assert.doesNotMatch(h.sent[0].mail.text,/maps|22\.28012/);
  assert.equal(h.images.filter(item=>item==='thumbnail').length,0);
  const shared=await h.request('location',{...point,email:'untrusted@example.test',recipient:'untrusted@example.test'});
  assert.equal(shared.statusCode,200);assert.equal(shared.body.delivered,true);
  assert.equal(h.sent.length,2);
  assert.deepEqual(h.sent.map(item=>item.mail.to),[['owner@example.test'],['owner@example.test']]);
  assert.match(h.sent[1].mail.text,/https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=22\.280120%2C114\.189130/);
  assert.match(h.sent[1].mail.text,/about 13 m/);
  assert.match(h.sent[1].id,/-location$/);
  assert.ok([...h.records.values()].every(row=>row.mail===null&&row.recipient===null));
});

test('repeated location submission reuses its receipt and does not email the owner twice',async()=>{
  const h=harness(),point=h.position();
  await h.request('open');
  const first=await h.request('location',point),second=await h.request('location',point);
  assert.equal(first.body.delivered,true);assert.equal(second.body.delivered,true);
  assert.equal(h.sent.length,2);assert.equal(h.records.size,2);
});

test('an explicit location retry can recover its queued open notice before sending the location',async()=>{
  const h=harness({accept:attempt=>attempt>1}),point=h.position();
  const opened=await h.request('open');
  assert.equal(opened.statusCode,202);assert.equal(opened.body.delivered,false);
  const waiting=await h.request('location',point);
  assert.equal(waiting.statusCode,202);assert.equal(waiting.body.delivered,false);
  assert.equal(h.sent.length,1,'lease/backoff prevents a premature retry');
  h.advance(11000);
  const recovered=await h.request('location',point);
  assert.equal(recovered.statusCode,200);assert.equal(recovered.body.delivered,true);
  assert.equal(h.sent.length,3);
  assert.equal(h.sent[0].id,h.sent[1].id,'retry retains the stable open message ID');
  assert.match(h.sent[2].id,/-location$/);
});

test('SMTP failure stays queued and a retry uses the first consented position',async()=>{
  const h=harness({accept:attempt=>attempt!==2}),point=h.position();
  await h.request('open');
  const queued=await h.request('location',point);
  assert.equal(queued.statusCode,202);assert.equal(queued.body.delivered,false);
  h.advance(11000);
  const retried=await h.request('location',{...h.position(),latitude:23});
  assert.equal(retried.body.delivered,true);assert.equal(h.sent.length,3);
  assert.equal(h.sent[1].id,h.sent[2].id);
  assert.equal(h.sent[1].mail.text,h.sent[2].mail.text);
  assert.match(h.sent[2].mail.text,/query=22\.280120/);
});

test('invalid, expired or missing location is rejected before creating a location email',async()=>{
  const h=harness();await h.request('open');
  const images=h.images.length;
  for(const change of [{latitude:null},{longitude:181},{accuracy:-1},{timestamp:0}]) {
    const result=await h.request('location',{...h.position(),...change});
    assert.equal(result.statusCode,422);assert.equal(result.body.error,'invalid_position');
  }
  assert.equal(h.sent.length,1);assert.equal(h.records.size,1);assert.equal(h.images.length,images);
});

test('unpublished or unmapped owner does not accept location or expose an address',async()=>{
  const h=harness({owner:null});const result=await h.request('location',h.position());
  assert.deepEqual(result.body,{available:false});
  assert.equal(h.sent.length,0);assert.equal(h.records.size,0);
});

test('cross-origin location submission is rejected without database or mail access',async()=>{
  const h=harness();const result=await h.request('location',h.position(),{origin:'https://outside.example.test'});
  assert.equal(result.statusCode,403);assert.equal(h.queries.length,0);assert.equal(h.sent.length,0);
});

test('preview captures the location email without sending it or loading external images',async()=>{
  const h=harness({env:'preview',lang:'zh-Hant'});await h.request('open');
  const result=await h.request('location',h.position());
  assert.equal(result.statusCode,200);assert.equal(result.body.capture,true);
  assert.match(result.body.sample.text,/query=22\.280120/);
  assert.equal(h.sent.length,0);assert.equal(h.images.length,0);
});
