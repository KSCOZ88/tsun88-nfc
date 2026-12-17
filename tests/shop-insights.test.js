const test=require('node:test');
const assert=require('node:assert/strict');
const a=require('../server/shop-insights');
test('Only anonymous events and hashed checkout keys are accepted',()=>{
 const e={id:require('node:crypto').randomUUID(),source:'instagram',stage:8,order:'a'.repeat(64)};
 assert.ok(a.valid(e));
 for(const delta of [{phone:'123'},{source:'https://example.org'},{order:'TS123'},{stage:9},{stage:4}])assert.ok(!a.valid({...e,...delta}));
});
test('Periods begin at Hong Kong midnight and include today',()=>{
 const now=Date.parse('2026-11-30T16:05Z');
 assert.deepEqual(a.bounds('7',now),{from:'2026-11-25',to:'2026-12-01'});
 assert.equal(a.bounds('month',now).from,'2026-12-01');
 assert.throws(()=>a.bounds('all'));
});
test('Paid visits and paid orders are distinct and pending does not increase sales',()=>{
 const o={merchant_order_id:'secret',date:'2026-12-01T16:55Z',method:'stripe',status:'paid',cents:38800};
 const r=a.aggregate({},[{stage:9,channel:'google',n:1},{stage:2,channel:'google',n:3}],[o,o,{...o,status:'pending'}]);
 assert.deepEqual(r.stages,[4,4,1,1,1,1,1,1,1]);
 assert.equal(r.paid,2);assert.equal(r.channels.google.paid,1);
 assert.equal(r.methods.stripe.total,3);assert.equal(r.daily['2026-12-02'],77600);
 assert.ok(!JSON.stringify(r).includes('secret'));
});
test('Pre-launch test payments stay in history but are excluded from online reporting',async()=>{
 const rows=['10:50:23','10:50:24'].map((time,i)=>({merchant_order_id:String(i),status:'paid',created_at:'2026-12-16T'+time+'+08:00'}));
 const result=await a.eligible(async (_,json)=>JSON.parse(json),rows,'2026-12-01');
 assert.deepEqual(result.map(x=>x.merchant_order_id),['1']);
 assert.equal(rows.length,2);
});
const vm=require('node:vm');
const script=require('node:fs').readFileSync(require.resolve('../assets/store-journey.js'),'utf8');
function browser(){
 const events=[],store=new Map(),session=new Map();
 function page(q,step='home',dnt=false){
  const storage=m=>({getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)});
  const location=new URL('https://www.8tsun8.com/'+q);
  const noop=()=>{};
  vm.runInNewContext(script,{URL,location,crypto,window:{crypto,addEventListener:noop},navigator:{userAgent:'Safari',doNotTrack:dnt?'1':'0'},
   document:{getElementById:()=>({dataset:{step:'name'}}),querySelector:()=>({id:step}),querySelectorAll:()=>[],addEventListener:noop},
   sessionStorage:storage(session),localStorage:storage(store),MutationObserver:class{},fetch:async(_,o)=>events.push(JSON.parse(o.body))});
 }
 return {page,events,session};
}
test('IG attribution persists on internal pages, deduplicates browsers and separates ads',()=>{
 const {page,events,session}=browser(),q='?utm_source=instagram&utm_medium=paid_social&utm_content=';
 page(q+'lucky-01');page('','customize');page('','customize');session.clear();page(q+'lucky-01');page(q+'nfc-02');
 assert.equal(events.length,4);assert.ok(events.every(a.valid));
 assert.equal(events[0].visitor,events[2].visitor);assert.notEqual(events[0].id,events[2].id);
 assert.equal(events[1].stage,2);assert.equal(events[1].ad,'lucky-01');
 assert.equal(events[3].ad,'nfc-02');assert.notEqual(events[3].visitor,events[2].visitor);
});
test('Opt out, untagged traffic, bad codes and unexpected fields',()=>{
 const {page,events}=browser();
 page('?utm_source=ig&ad_id=1','home',true);page('?utm_source=ig&ad_id={{ad.id}}');
 assert.equal(events.length,1);assert.equal(events[0].ad,undefined);
 const e={...events[0],visitor:crypto.randomUUID(),ad:'12345'};
 assert.ok(a.valid(e));
 for(const delta of [{ad:'a@b'},{visitor:null},{source:'google'},{ad:'a'.repeat(65)},{extra:1}])assert.ok(!a.valid({...e,...delta}));
});
test('Only hashes reach database for ad visitors, verified orders use distinct tokens',async()=>{
 const sqls=[],sql=async(s,...values)=>sqls.push([s.join('?'),values]);
 const visitor=crypto.randomUUID();
 await a.save(sql,{visitor,ad:'a',source:'instagram',id:crypto.randomUUID(),stage:2,order:''});
 assert.ok(!JSON.stringify(sqls).includes(visitor));
 await a.adReport(sql,'2026-12-01',[]);
 assert.match(sqls[1][0],/count\(distinct token\)/);assert.match(sqls[1][0],/count\(distinct ad_visitor\) filter/);
});
