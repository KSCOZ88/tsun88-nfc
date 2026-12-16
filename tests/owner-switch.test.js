'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const test=require('node:test');

test('real receipt links have the owner handler, while sample, copied and external links stay clean',()=>{
 const host='https://www.8tsun8.com';
 const canonical=host+'/p/lucky-123456ABCDEF?b=green1';
 const timers=[];
 const db=new Map(),context={URL,location:new URL(host+'/'),crypto:require('node:crypto').webcrypto,localStorage:{setItem:(k,v)=>db.set(k,v)},setTimeout:fn=>timers.push(fn)};
 vm.createContext(context);
 vm.runInContext(fs.readFileSync('assets/tsun-profile-url.js','utf8'),context);
 vm.runInContext(fs.readFileSync('scripts/paid-order.js','utf8'),context);
 const fields={},handlers={};
 const root={dataset:{},querySelector:s=>fields[s]??={addEventListener:(k,fn)=>{handlers[k]=fn}}};
 const order={id:'DEMO',petName:'Lucky',cloudProfile:{publicUrl:canonical}};
 for(const english of [true,false]){
  context.renderPaidReceipt(root,'done',order,(zh,en)=>english?en:zh);
  const view=fields['[data-receipt-view]'];
  assert.equal(view.href,canonical);
  assert.equal(view.textContent,english?'View NFC profile':'查看 NFC 檔案');
  handlers.click({currentTarget:view,button:0});
  assert.equal(order.cloudProfile.publicUrl,canonical);
  assert.ok(view.href.startsWith(canonical+'#owner-view-'));
  timers.shift()();timers.shift();
  assert.equal(view.href,canonical);
  for(const url of [host+'/owner-result.html',host+'/scan-preview.html?lang=en',canonical.replace(host,'https://external.invalid')]){
   view.href=url;
   handlers.click({currentTarget:view,button:0});
   assert.equal(view.href,url);
  }
  view.href=canonical.replace('www.8tsun8','8tsun8');
  handlers.click({currentTarget:view,button:0});
  assert.ok(view.href.startsWith(canonical+'#owner-view-'));
  timers.shift()();timers.shift();
 }
});

test('choosing another tag prompts for edits, photo or notification email, preserves current tag on failure',async()=>{
 const src=fs.readFileSync('scripts/owner.js','utf8');
 const el={id:'owner',values:{}},selector={value:'two'};
 const requests=[],prompts=[];
 const ctx={URLSearchParams,document:{querySelector:s=>s==='form'?el:{}},location:{search:''},FormData:function(){return Object.entries(el.values)},window:{confirm:text=>{prompts.push(text);return ctx.answer}},
  answer:false,request:async (action,data)=>{requests.push(data.slug);if(ctx.fail)throw Error('network');return {slug:data.slug}},render(){},run:fn=>fn()};
 vm.createContext(ctx);
 vm.runInContext(src.slice(0,src.indexOf('async function request('))+src.slice(src.indexOf('async function refresh'),src.indexOf('function login'))+src.slice(src.indexOf('let draft='),src.indexOf('function switchTab('))+
 'function reset(english){en=english;busy=photoBusy=false;state={slug:"one",email:"test@example.invalid",pet:{breed:"Lucky"}};draft={...state.pet,email:state.email,photo_data:photo()};orderDraft={stage:2}}',ctx);
 for(const english of [false,true]){
  ctx.reset(english);
  el.values={breed:'Lucky',email:'test@example.invalid'};
  selector.value='two';await ctx.chooseTag(selector);assert.equal(requests.at(-1),'two');
  assert.equal(vm.runInContext('state.slug',ctx),'two');
  assert.equal(vm.runInContext('orderDraft.stage',ctx),2);
  ctx.reset(english);ctx.answer=false;
  for(const change of ['breed','email','photo']){
   const calls=requests.length;
   ctx.reset(english);
   el.values={breed:'Lucky',email:'test@example.invalid'};
   if(change==='photo')vm.runInContext("draft.photo_data='photo'",ctx);
   else el.values[change]='changed';
   selector.value='two';await ctx.chooseTag(selector);
   assert.equal(requests.length,calls);assert.equal(selector.value,'one');
   assert.match(prompts.at(-1),english?/unsaved changes/:/尚未儲存/);
  }
  vm.runInContext('photoBusy=true',ctx);const n=prompts.length;
  selector.value='two';await ctx.chooseTag(selector);assert.equal(prompts.length,n);assert.equal(selector.value,'one');
  vm.runInContext('photoBusy=false',ctx);
  ctx.answer=true;ctx.fail=true;selector.value='two';await assert.rejects(ctx.chooseTag(selector),/network/);
  assert.equal(selector.value,'one');assert.equal(vm.runInContext('draft.photo_data',ctx),'photo');
  ctx.fail=false;selector.value='two';await ctx.chooseTag(selector);
  assert.equal(vm.runInContext('state.slug',ctx),'two');assert.equal(vm.runInContext('draft',ctx),null);
 }
});
