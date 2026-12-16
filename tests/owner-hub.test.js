const test=require('node:test');
const assert=require('node:assert/strict');
const {make,shipping,profile,lookup}=require('../server/owner-hub');
const {ownerLinks}=require('../server/email-template');
const origin='https://www.8tsun8.com';
async function check(body,options={}){
 const headers={host:'www.8tsun8.com',origin,'content-type':'application/json',...options.headers};
 let status=200,out;
 await make({config:()=>({signingKey:'test',preview:!!options.preview}),connect:()=>{throw Error('no access')}})(
 {method:'POST',headers,body:{id:'TS123',...body}},
 {setHeader(){},status(n){status=n;return this},json(v){out=v}});
 assert.ok(out.error);return status;
}
test('No public writer or merchant override',async()=>{
 assert.equal(await check({action:'save'}),401);
 assert.equal(await check({action:'ship'}),403);
 assert.equal(await check({action:'ship',merchant:true}),403);
 assert.equal(await check({action:'read'},{preview:true}),404);
 assert.equal(await check({action:'verify'},{headers:{origin:'https://example.org'}}),403);
});
test('Shipping requires carrier and tracking at dispatch',()=>{
 assert.throws(()=>shipping({stage:4,number:'',carrier:'SF'}));
 assert.throws(()=>shipping({stage:6,number:'abc',carrier:'SF'}));
 assert.equal(shipping({stage:4,number:' ABC ',carrier:'SF'}).number,'ABC');
 assert.throws(()=>profile({public_slug:'forged'}));
});
test('Mail links carry only the order reference, language and intended screen',()=>{
 for(const lang of ['en','zh-Hant']){
 const r=ownerLinks('TEST-1',lang);
 assert.match(r.html,/view=order/);assert.match(r.text,/view=profile/);assert.ok(!r.html.includes('staff='));
 assert.ok(r.html.includes(lang==='en'?'Track my order':'查詢訂單進度'));
 }
});
test('Online orders expose only the verified profile using the existing tag URL',async()=>{
 const url=origin+'/p/pet-test-ABCDEF123456?base=pink6';
 const responses=[[{slug:'ABCDEF123456',provider:'stripe',pet:'Pet'},{slug:'BBBBBBBBBBBB',mail:'other@example.com'}],[],[{payment_provider:'stripe',profiles:[{url}]}]];
 const r=await lookup(async()=>responses.shift(),'TS123',async()=>({delivery:{customerEmail:'Owner@Example.Com'}}));
 assert.equal(r.email,'owner@example.com');assert.deepEqual(r.links,[{url,slug:'ABCDEF123456',name:'Pet'}]);
});
