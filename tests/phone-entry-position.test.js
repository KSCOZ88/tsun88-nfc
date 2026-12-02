'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

test('mobile Done ends phone editing and leaves the current scroll position to the browser',()=>{
  const input=new EventTarget(),window=new EventTarget(),document=new EventTarget();
  const viewport=new EventTarget(),frames=[],scrollRequests=[];
  Object.assign(viewport,{height:844,scale:1});
  Object.assign(window,{visualViewport:viewport,innerWidth:390,scrollTo:options=>scrollRequests.push(options)});
  document.documentElement={clientHeight:844};
  input.closest=()=>true;
  let blurs=0;
  input.blur=()=>{blurs++;input.dispatchEvent(new Event('blur'));};
  const context=vm.createContext({window,document,input,matchMedia:()=>({matches:true}),
    currentBuilderTab:()=>'decor-back',requestAnimationFrame:callback=>frames.push(callback)});
  vm.runInContext(fs.readFileSync(require.resolve('../scripts/phone-entry-position.js'),'utf8'),context);
  context.bindPhoneDoneKey(input);
  function resize(height){viewport.height=height;viewport.dispatchEvent(new Event('resize'));}
  for(const manual of [false,true]){
    window.scrollY=240;
    input.dispatchEvent(new Event('focus'));resize(498);window.scrollY=400;
    if(manual){document.dispatchEvent(new Event('touchmove'));window.scrollY+=60;}
    const done=Object.assign(new Event('keydown',{cancelable:true}),{key:'Enter'});
    input.dispatchEvent(done);assert.ok(done.defaultPrevented);
    resize(750);resize(844);
    while(frames.length)frames.shift()();
  }
  assert.equal(blurs,2);
  assert.deepEqual(scrollRequests,[]);
});
