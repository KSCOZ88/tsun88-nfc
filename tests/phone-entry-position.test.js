'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../scripts/phone-entry-position.js'),'utf8');

function form(mobile=true){
  const frames=new Map(), fields={}, attributes=new Set(), distances=[];
  let frameId=0, timerId=0;
  const timers=new Map();
  const target=new EventTarget(), viewport=Object.assign(new EventTarget(),{height:844,offsetTop:0});
  const document=new EventTarget();
  document.body=new EventTarget();
  const builder=Object.assign(new EventTarget(),{
    dataset:{step:'decor-back'}, contains:el=>Object.values(fields).includes(el),
    classList:{contains:()=>true},hasAttribute:name=>attributes.has(name),
    querySelector:()=>({getBoundingClientRect:()=>({top:fields.ownerName.top-60,bottom:fields.ownerPhoneConfirmed.top+120})}),
    toggleAttribute:(name,on)=>on?attributes.add(name):attributes.delete(name),
    removeAttribute:name=>attributes.delete(name)
  });
  for(const [id,top] of Object.entries({firstName:240,ownerName:220,ownerPhone:330,ownerPhoneConfirmed:390})){
    fields[id]={id,top,matches:selectors=>selectors.split(',').includes('#'+id),
      closest:()=>null,getBoundingClientRect(){return {top:this.top};},
      blur:()=>{document.activeElement=null;}};
  }
  document.activeElement=null;
  const window=Object.assign(target,{visualViewport:viewport,scrollBy:({top})=>{
    distances.push(top);
    for(const field of Object.values(fields))field.top-=top;
  }});
  document.body.scrollBy=window.scrollBy;
  const context=vm.createContext({window,document,matchMedia:()=>({matches:mobile}),
    MutationObserver:class{observe(){}},
    setTimeout:cb=>{timers.set(++timerId,cb);return timerId;},clearTimeout:id=>timers.delete(id),
    requestAnimationFrame:fn=>{frames.set(++frameId,fn);return frameId;},
    cancelAnimationFrame:id=>frames.delete(id)});
  vm.runInContext(source,context);
  context.bindBuilderEntry(builder);
  function fire(host,type,element,props={}){
    const e=Object.assign(new Event(type,{cancelable:true}),props);
    Object.defineProperty(e,'target',{value:element});
    host.dispatchEvent(e);
    return e;
  }
  return {fields,document,builder,attributes,distances,
    tap(id){const field=fields[id];fire(document,'pointerdown',field);document.activeElement=field;fire(builder,'focusin',field);},
    event:(type,id,props)=>fire(builder,type,fields[id],props),
    swipe:()=>fire(document,'touchmove',fields.ownerPhone),
    expire(){for(const [id,cb] of timers){timers.delete(id);cb();}},
    scrollByBrowser(n){for(const field of Object.values(fields))field.top-=n;window.dispatchEvent(new Event('scroll'));},
    pan(offset){viewport.offsetTop=offset;viewport.dispatchEvent(new Event('scroll'));},
    resize(h){viewport.height=h;viewport.dispatchEvent(new Event('resize'));},
    flush(){for(const [id,cb] of frames){frames.delete(id);cb();}}
  };
}
for(const id of ['firstName','ownerName','ownerPhone']){
  test(id+' keeps the reading position through keyboard dismissal',()=>{
    const page=form();
    if(id==='firstName')page.builder.dataset.step='name';
    page.tap(id);page.resize(474);page.flush();
    assert.ok(page.attributes.has('data-entry-keyboard'));
    page.fields[id].top-=90;
    page.event('input',id);
    assert.equal(page.document.activeElement,page.fields[id]);
    assert.deepEqual(page.distances,[]);
    assert.ok(page.event('keydown',id,{key:'Enter'}).defaultPrevented);
    page.resize(620);page.flush();
    assert.deepEqual(page.distances,[]);
    // Safari moves the document again as its keyboard accessory closes.
    page.scrollByBrowser(180);
    page.resize(844);page.flush();page.resize(845);page.flush();
    assert.deepEqual(page.distances,id==='firstName'?[-270]:[-180]);
    assert.ok(!page.attributes.has('data-entry-keyboard'));
    assert.equal(page.document.activeElement,null);
  });
}
test('finishing Chinese composition retains focus',()=>{
  const page=form();page.tap('ownerName');
  assert.ok(!page.event('keydown','ownerName',{key:'Enter',isComposing:true}).defaultPrevented);
  assert.equal(page.document.activeElement,page.fields.ownerName);
});
test('a manual swipe while typing or during keyboard dismissal takes priority',()=>{
  for(const when of ['typing','dismissal']){
    const page=form();page.tap('ownerPhone');page.resize(450);page.fields.ownerPhone.top-=100;
    if(when==='typing')page.swipe();
    page.document.activeElement=null;page.resize(844);
    if(when==='dismissal')page.swipe();
    page.flush();
    assert.deepEqual(page.distances,[]);
  }
});
test('changing fields or confirming uses the last control the customer touched',()=>{
  const page=form();page.tap('ownerName');page.resize(480);page.fields.ownerName.top-=110;
  page.tap('ownerPhone');page.fields.ownerPhone.top-=70;
  page.tap('ownerPhoneConfirmed');page.event('change','ownerPhoneConfirmed');
  page.resize(844);page.flush();
  assert.equal(page.document.activeElement,page.fields.ownerPhoneConfirmed);
  assert.deepEqual(page.distances,[]);
  page.tap('ownerPhoneConfirmed');page.event('change','ownerPhoneConfirmed');
  page.resize(830);page.flush();assert.deepEqual(page.distances,[]);
});
test('desktop, unchanged coordinates and explicit navigation require no correction',()=>{
  for(const mode of ['desktop','unchanged','navigation']){
    const page=form(mode!=='desktop');
    page.tap('ownerPhone');page.resize(450);
    if(mode!=='unchanged')page.fields.ownerPhone.top-=80;
    if(mode==='navigation')page.builder.dataset.step='base';
    page.resize(844);page.flush();
    assert.deepEqual(page.distances,[]);
  }
});

test('Safari accessory Done without Enter preserves the visible phone after viewport growth and a late native scroll',()=>{
  const page=form();page.tap('ownerPhone');page.resize(480);
  page.pan(100);page.event('input','ownerPhone');
  page.document.activeElement=null;page.event('focusout','ownerPhone');
  page.resize(655);page.resize(838);page.flush();
  page.pan(0);page.scrollByBrowser(340);page.flush();
  assert.equal(page.fields.ownerPhone.top,230);
  assert.ok(page.attributes.has('data-contact-reading'));
  page.expire();page.scrollByBrowser(80);page.flush();
  assert.equal(page.fields.ownerPhone.top,230);
});
test('a deliberate swipe inside the form establishes a new position, and a swipe away restores sticky navigation',()=>{
  const page=form();page.tap('ownerPhone');page.resize(475);
  page.event('input','ownerPhone');page.swipe();page.scrollByBrowser(55);
  const edited=page.fields.ownerPhone.top;
  page.document.activeElement=null;page.event('focusout','ownerPhone');
  page.resize(844);page.flush();page.scrollByBrowser(200);page.flush();
  assert.equal(page.fields.ownerPhone.top,edited);
  page.swipe();page.scrollByBrowser(650);page.flush();
  assert.equal(page.fields.ownerPhone.top,edited-650);
  assert.ok(!page.attributes.has('data-contact-reading'));
});
test('confirming while the keyboard is open keeps the check and phone together through late panning',()=>{
  const page=form();page.tap('ownerPhone');page.resize(470);page.tap('ownerPhoneConfirmed');
  page.event('input','ownerPhoneConfirmed');
  page.resize(844);page.flush();page.scrollByBrowser(220);page.flush();
  assert.equal(page.fields.ownerPhoneConfirmed.top,390);
  assert.equal(page.fields.ownerPhone.top,330);
  assert.ok(page.attributes.has('data-contact-reading'));
});
test('reopening an already-confirmed phone and using Done without typing holds the keyboard view',()=>{
  const page=form();page.tap('ownerPhoneConfirmed');page.tap('ownerPhone');page.resize(460);
  page.pan(120);
  page.document.activeElement=null;page.event('focusout','ownerPhone');
  page.resize(844);page.pan(0);page.flush();page.scrollByBrowser(190);page.flush();
  assert.equal(page.fields.ownerPhone.top,210);
  assert.ok(page.attributes.has('data-contact-reading'));
});

test('a check made after Done survives delayed restoration until the customer scrolls',()=>{
  const page=form();
  page.tap('ownerPhone');page.resize(480);page.event('input','ownerPhone');
  page.document.activeElement=null;page.event('focusout','ownerPhone');
  page.resize(844);page.flush();page.expire();
  page.tap('ownerPhoneConfirmed');page.event('input','ownerPhoneConfirmed');page.event('change','ownerPhoneConfirmed');
  page.expire();page.scrollByBrowser(395);page.flush();
  assert.equal(page.fields.ownerPhone.top,330);
  assert.equal(page.fields.ownerPhoneConfirmed.top,390);
  page.swipe();page.scrollByBrowser(395);page.flush();
  assert.equal(page.fields.ownerPhone.top,-65);
});
