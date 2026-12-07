'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../scripts/phone-entry-position.js'),'utf8');

function phonePage(id='ownerPhone'){
  let fieldTop=200,frameId=0;
  const frames=new Map(),distances=[];
  const element=(top,bottom)=>({getBoundingClientRect:()=>({top:top(),bottom:bottom()})});
  const document=new EventTarget(),viewport=new EventTarget();
  Object.assign(viewport,{height:844,offsetTop:0});
  const screen=Object.assign(new EventTarget(),{visualViewport:viewport,
    scrollBy:({top})=>{fieldTop-=top;distances.push(top);}});
  const field=element(()=>fieldTop,()=>fieldTop+140);
  const label=element(()=>fieldTop+145,()=>fieldTop+188);
  const input=Object.assign(new EventTarget(),element(()=>fieldTop+55,()=>fieldTop+103));
  input.id=id;
  const contact={querySelector:()=>label};
  const attrs=new Set(),styles=new Map();
  const builder={matches:()=>true,hasAttribute:key=>attrs.has(key),
    toggleAttribute:(key,on)=>on?attrs.add(key):attrs.delete(key),style:{setProperty:(key,value)=>styles.set(key,value)},
    querySelector:selector=>selector==='.mobile-builder-nav'
    ?element(()=>64,()=>110):element(()=>viewport.height-70,()=>viewport.height)};
  input.closest=selector=>({'#customize':builder,'.back-contact-box':contact,'.field':field})[selector];
  input.blur=()=>{document.activeElement=null;input.dispatchEvent(new Event('blur'));};
  document.querySelector=()=>element(()=>0,()=>64);
  const context=vm.createContext({window:screen,document,matchMedia:()=>({matches:true}),
    setTimeout:()=>1,clearTimeout:()=>{},requestAnimationFrame:callback=>{frames.set(++frameId,callback);return frameId;},
    cancelAnimationFrame:id=>frames.delete(id)});
  vm.runInContext(source,context);
  context.bindOwnerContactReview(input);
  document.activeElement=input;
  input.dispatchEvent(new Event('focus'));
  return {input,document,distances,attrs,styles,tap(){document.activeElement=null;input.dispatchEvent(new Event('pointerdown'));document.activeElement=input;input.dispatchEvent(new Event('focus'));},setTop:y=>{fieldTop=y;},flush(){for(const [id,run] of frames){frames.delete(id);run();}},
    pan(top){viewport.offsetTop=top;viewport.dispatchEvent(new Event('scroll'));},
    resize(h){viewport.height=h;viewport.dispatchEvent(new Event('resize'));}};
}

test('typing and dismissing the phone keyboard keep already-visible controls in place',()=>{
  const page=phonePage();
  page.resize(510);page.flush();
  page.input.dispatchEvent(new Event('input'));page.flush();
  const done=Object.assign(new Event('keydown',{cancelable:true}),{key:'Enter'});
  page.input.dispatchEvent(done);
  assert.ok(done.defaultPrevented);
  assert.equal(page.document.activeElement,null);
  page.resize(700);page.resize(844);page.flush();
  assert.deepEqual(page.distances,[]);
});

test('keyboard dismissal leaves the browser scroll position alone after native panning',()=>{
  const page=phonePage();
  page.resize(480);page.flush();
  page.input.blur();page.setTop(15);page.resize(844);page.flush();
  assert.deepEqual(page.distances,[]);
  page.resize(850);page.flush();assert.deepEqual(page.distances,[]);
});

test('customers can continue scrolling during keyboard dismissal',()=>{
  const page=phonePage();
  page.resize(480);page.flush();page.setTop(15);page.input.blur();
  page.document.dispatchEvent(new Event('touchmove'));
  page.resize(844);page.flush();assert.deepEqual(page.distances,[]);
});

test('typing or tapping confirmation does not recenter a partly covered phone field',()=>{
  const page=phonePage();
  page.setTop(430);page.resize(480);page.flush();
  page.input.dispatchEvent(new Event('input'));page.flush();
  page.setTop(15);
  const checkbox=new EventTarget();
  page.input.dispatchEvent(Object.assign(new Event('blur'),{relatedTarget:checkbox}));
  page.document.activeElement=checkbox;
  page.resize(640);page.flush();page.resize(844);page.flush();
  assert.deepEqual(page.distances,[]);
  assert.equal(page.document.activeElement,checkbox);
});

test('owner review keeps a visible name in place even if the phone confirmation is below the keyboard',()=>{
  const page=phonePage('ownerName');
  page.setTop(290);page.resize(480);page.flush();
  assert.deepEqual(page.distances,[]);
  page.input.blur();page.resize(844);page.flush();
  assert.deepEqual(page.distances,[]);
  assert.equal(page.document.activeElement,null);
});

test('the live preview follows the visible viewport through keyboard pan and dismissal without taking focus',()=>{
  const page=phonePage('ownerName');
  page.resize(390);page.pan(135);page.flush();
  assert.equal(page.styles.get('--contact-visual-top'),'135px');
  assert.ok(page.attrs.has('data-short-contact-view'));
  assert.equal(page.document.activeElement,page.input);
  page.input.blur();page.pan(0);page.resize(844);page.flush();
  assert.equal(page.styles.get('--contact-visual-top'),'0px');
  assert.ok(!page.attrs.has('data-short-contact-view'));
  assert.ok(page.attrs.has('data-review-contact'));
  assert.deepEqual(page.distances,[]);
});

for(const id of ['ownerName','ownerPhone']){
  test(id+' returns to the position before the tap after native keyboard panning',()=>{
    const page=phonePage(id);
    page.tap();page.resize(470);page.setTop(40);page.flush();
    page.input.dispatchEvent(new Event('input'));page.flush();
    assert.deepEqual(page.distances,[]);
    page.input.blur();page.resize(630);page.flush();
    assert.deepEqual(page.distances,[]);
    page.resize(844);page.flush();
    assert.deepEqual(page.distances,[-160]);
    page.pan(0);page.flush();
    assert.deepEqual(page.distances,[-160]);
  });
}
test('manual scrolling while editing cancels restoration',()=>{
  const page=phonePage();page.tap();page.resize(470);page.setTop(30);
  page.document.dispatchEvent(new Event('touchmove'));page.input.blur();
  page.resize(844);page.flush();assert.deepEqual(page.distances,[]);
});
