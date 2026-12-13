'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../scripts/phone-entry-position.js'),'utf8');

function makePage(mobile=true){
  const viewport=Object.assign(new EventTarget(),{height:844});
  const document={activeElement:null};
  const window=Object.assign(new EventTarget(),{visualViewport:viewport});
  const attributes=new Set();
  let observed;
  window.IntersectionObserver=class{
    constructor(callback){observed=callback;}
    observe(){}
  };
  const preview={};
  const anchor=()=>({before(node){assert.equal(node,preview);node.nextElementSibling=this;}});
  const controls=anchor(),charms=anchor();
  preview.nextElementSibling=controls;
  const nodes={'.preview-stack':preview,'.controls':controls,'#decorGridBack':charms,'.back-contact-box':{}};
  const media=Object.assign(new EventTarget(),{matches:mobile});
  let onNavigation;
  const builder=Object.assign(new EventTarget(),{
    dataset:{step:'decor-back'},matches:()=>builder.dataset.step==='decor-back',contains:field=>!!field?.id,
    querySelector:selector=>nodes[selector],hasAttribute:name=>attributes.has(name),
    toggleAttribute(name,on){if(on)attributes.add(name);else attributes.delete(name);}
  });
  // Deliberately provide no scrolling, focus or animation-frame APIs. Entry
  // must work in full without using any of them, even after several resizes.
  vm.runInNewContext(source+'\nbindBuilderEntry(builder);',{
    builder,window,document,IntersectionObserver:window.IntersectionObserver,
    MutationObserver:class{constructor(callback){onNavigation=callback;}observe(){}},
    matchMedia:()=>media
  });
  function field(id){
    return {id,matches:selectors=>selectors.split(',').includes('#'+id),
      blur:()=>{document.activeElement=null;}};
  }
  function fire(type,target,props={}){
    const event=Object.assign(new Event(type,{cancelable:true}),props);
    Object.defineProperty(event,'target',{value:target});
    builder.dispatchEvent(event);
    return event;
  }
  function focus(target){document.activeElement=target;fire('focusin',target);}
  function resize(h){viewport.height=h;viewport.dispatchEvent(new Event('resize'));}
  return {field,fire,focus,resize,viewport,document,attributes,
    preview,controls,charms,
    step(value){builder.dataset.step=value;onNavigation();},
    mobile(value){media.matches=value;media.dispatchEvent(new Event('change'));},
    contactBounds:(bottom,height=300)=>observed([{boundingClientRect:{bottom,height}}])};
}
for(const id of ['ownerName','ownerPhone','firstName']){
  test(id+' keeps focus while typing and accepts Done without taking over scrolling',()=>{
    const p=makePage(),field=p.field(id);
    p.focus(field);p.resize(460);p.fire('input',field);
    assert.ok(p.attributes.has('data-entry-keyboard'));
    assert.equal(p.document.activeElement,field);
    assert.ok(p.fire('keydown',field,{key:'Enter'}).defaultPrevented);
    assert.equal(p.document.activeElement,null);
    p.resize(640);p.resize(844);p.viewport.dispatchEvent(new Event('scroll'));
    assert.ok(!p.attributes.has('data-entry-keyboard'));
  });
}
test('native accessory Done can blur without Enter, before or after keyboard resize',()=>{
  for(const blurFirst of [true,false]){
    const p=makePage(),phone=p.field('ownerPhone');
    p.focus(phone);p.resize(470);
    if(blurFirst)phone.blur();
    p.resize(844);
    if(!blurFirst)phone.blur();
    p.fire('focusout',phone);p.resize(843);
    assert.equal(p.attributes.size,0);
  }
});
test('confirmation uses native input/change and never repositions the form',()=>{
  const p=makePage(),phone=p.field('ownerPhone'),check=p.field('ownerPhoneConfirmed');
  p.focus(phone);p.resize(470);p.focus(check);
  for(const type of ['pointerdown','click','input','change','touchmove','scroll']){
    assert.ok(!p.fire(type,check).defaultPrevented);
  }
  p.resize(844);
  assert.equal(p.document.activeElement,check);
  assert.equal(p.attributes.size,0);
});
test('the mobile header pins only after the contact form is above the viewport',()=>{
  const p=makePage();
  p.contactBounds(200);p.resize(460);
  assert.ok(!p.attributes.has('data-past-contact'));
  p.contactBounds(-1);p.resize(844);
  assert.ok(p.attributes.has('data-past-contact'));
  p.contactBounds(40);assert.ok(!p.attributes.has('data-past-contact'));
  p.contactBounds(0,0);assert.ok(!p.attributes.has('data-past-contact'));
});
test('composing a Chinese name and desktop contact Enter keep native behaviour',()=>{
  for(const [mobile,key] of [[true,{isComposing:true}],[true,{keyCode:229}],[false,{}]]){
    const p=makePage(mobile),name=p.field('ownerName');
    p.focus(name);
    assert.ok(!p.fire('keydown',name,{key:'Enter',...key}).defaultPrevented);
    assert.equal(p.document.activeElement,name);
  }
});

test('the original board stays directly before the first charm controls on mobile',()=>{
  const p=makePage();
  assert.equal(p.preview.nextElementSibling,p.charms);
  p.focus(p.field('ownerPhone'));p.resize(430);p.resize(844);p.contactBounds(-10);
  assert.equal(p.preview.nextElementSibling,p.charms);
  p.step('face');assert.equal(p.preview.nextElementSibling,p.controls);
  p.step('decor-back');assert.equal(p.preview.nextElementSibling,p.charms);
  p.mobile(false);assert.equal(p.preview.nextElementSibling,p.controls);
  p.mobile(true);assert.equal(p.preview.nextElementSibling,p.charms);
});

test('leaving the name field for portraits clears a stale keyboard state even without viewport recovery',()=>{
  const p=makePage(),name=p.field('firstName');
  p.step('name');p.focus(name);p.resize(460);
  assert.ok(p.attributes.has('data-entry-keyboard'));
  p.step('face');
  assert.ok(!p.attributes.has('data-entry-keyboard'));
  p.resize(480);
  assert.ok(!p.attributes.has('data-entry-keyboard'));
  p.step('base');
  assert.ok(!p.attributes.has('data-entry-keyboard'));
});
test('leaving a text input restores the action bar even if the viewport is still short',()=>{
  const p=makePage(),phone=p.field('ownerPhone');
  p.focus(phone);p.resize(460);
  assert.ok(p.attributes.has('data-entry-keyboard'));
  phone.blur();p.fire('focusout',phone);
  assert.ok(!p.attributes.has('data-entry-keyboard'));
});
