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
