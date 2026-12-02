'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

test('closing the phone keyboard preserves the reading position and yields to manual scrolling',()=>{
  const window=new EventTarget(),document=new EventTarget(),input=new EventTarget();
  const viewport=new EventTarget(),frames=[];
  const originalTop=240;
  Object.assign(window,{innerWidth:390,visualViewport:viewport,scrollTo:({top})=>{window.scrollY=top;}});
  Object.assign(viewport,{height:844,scale:1});
  document.documentElement={clientHeight:844};
  input.closest=()=>true;
  const context=vm.createContext({window,document,input,matchMedia:()=>({matches:true}),
    currentBuilderTab:()=>'decor-back',requestAnimationFrame:callback=>frames.push(callback)});
  vm.runInContext(fs.readFileSync(require.resolve('../scripts/phone-entry-position.js'),'utf8')+'\nbindPhoneEntryPosition(input);',context);
  const resize=height=>{viewport.height=height;viewport.dispatchEvent(new Event('resize'));};
  for(const manual of [false,true]){
    window.scrollY=originalTop;
    input.dispatchEvent(new Event('focus'));resize(498);
    window.scrollY=400;
    if(manual)document.dispatchEvent(new Event('touchmove'));
    input.dispatchEvent(new Event('blur'));resize(844);
    while(frames.length)frames.shift()();
    assert.equal(window.scrollY,manual?400:originalTop);
  }
});
