'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../scripts/phone-entry-position.js'),'utf8');

function form(mobile=true){
  const frames=new Map(), fields={}, attributes=new Set(), distances=[];
  let frameId=0;
  const target=new EventTarget(), viewport=Object.assign(new EventTarget(),{height:844,offsetTop:0});
  const document=new EventTarget();
  const builder=Object.assign(new EventTarget(),{
    dataset:{step:'decor-back'}, contains:el=>Object.values(fields).includes(el),
    classList:{contains:()=>true},toggleAttribute:(name,on)=>on?attributes.add(name):attributes.delete(name),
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
  const context=vm.createContext({window,document,matchMedia:()=>({matches:mobile}),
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
    resize(h){viewport.height=h;viewport.dispatchEvent(new Event('resize'));},
    flush(){for(const [id,cb] of frames){frames.delete(id);cb();}}
  };
}
for(const id of ['firstName','ownerName','ownerPhone']){
  test(id+' stays put during input and corrects native panning once on keyboard dismissal',()=>{
    const page=form();
    page.tap(id);page.resize(474);page.flush();
    assert.ok(page.attributes.has('data-entry-keyboard'));
    page.fields[id].top-=90;
    page.event('input',id);
    assert.equal(page.document.activeElement,page.fields[id]);
    assert.deepEqual(page.distances,[]);
    assert.ok(page.event('keydown',id,{key:'Enter'}).defaultPrevented);
    page.resize(620);page.flush();
    assert.deepEqual(page.distances,[]);
    page.resize(844);page.flush();page.resize(845);page.flush();
    assert.deepEqual(page.distances,[-90]);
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
