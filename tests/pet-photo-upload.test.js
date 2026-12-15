'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const source=fs.readFileSync(require.resolve('../scripts/nfc-photo-upload.js'),'utf8');
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
function setup(photo='saved-photo',locale='en'){
  const elements=new Map();
  for(const id of ['nfcContinueBtn','nfcPhotoStatus','nfcAdjustPhoto','nfcPhotoInput','nfcPastePhoto'])elements.set(id,{disabled:false,hidden:false,textContent:'',dataset:{},addEventListener(){}});
  elements.set('petProfile',{active:true,classList:{contains(){return elements.get('petProfile').active;}}});
  const edits=[],alerts=[],requests=[];
  const context={state:{nfcProfile:{photoData:photo}},TsunI18n:{locale},document:{getElementById:id=>elements.get(id)},window:{TsunPhotoCrop:{edit(input,options){edits.push({input,options});const request=deferred();requests.push(request);return request.promise;}}},renderNfcDraftCard(){context.rendered++;},rendered:0,toast(message){alerts.push(message);},Promise,Error};
  vm.createContext(context);
  vm.runInContext('let nfcPhotoSequence=0,nfcPhotoTask=Promise.resolve();\n'+source,context);
  return {context,elements,edits,alerts,requests};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('an accepted crop replaces the photo only after confirmation',async()=>{
  const {context,elements,edits,requests}=setup();
  const file={name:'dog.jpg'};
  const pending=context.queueNfcPhoto(file);
  await tick();
  assert.equal(context.state.nfcProfile.photoData,'saved-photo');
  assert.equal(elements.get('nfcContinueBtn').disabled,true);
  assert.equal(elements.get('nfcPhotoInput').disabled,true);
  assert.equal(edits[0].input,file);
  requests[0].resolve('confirmed-jpeg');
  await pending;
  assert.equal(context.state.nfcProfile.photoData,'confirmed-jpeg');
  assert.equal(context.rendered,1);
  assert.equal(elements.get('nfcContinueBtn').disabled,false);
  assert.equal(elements.get('nfcAdjustPhoto').hidden,false);
});

test('cancel leaves both an existing photo and an empty profile unchanged',async()=>{
  for(const initial of ['saved-photo','']){
    const {context,elements,requests}=setup(initial);
    const pending=context.queueNfcPhoto({name:'replacement.jpg'});
    await tick();requests[0].resolve(null);await pending;
    assert.equal(context.state.nfcProfile.photoData,initial);
    assert.equal(context.rendered,0);
    assert.equal(elements.get('nfcContinueBtn').disabled,false);
    assert.equal(elements.get('nfcAdjustPhoto').hidden,!initial);
  }
});

test('a previous asynchronous edit cannot replace a newer photo or unlock its controls',async()=>{
  const {context,elements,requests}=setup();
  const first=context.queueNfcPhoto('first-source');await tick();
  const second=context.queueNfcPhoto('second-source');await tick();
  requests[0].resolve('stale-jpeg');await first;
  assert.equal(context.state.nfcProfile.photoData,'saved-photo');
  assert.equal(elements.get('nfcContinueBtn').disabled,true);
  assert.equal(elements.get('nfcPhotoInput').disabled,true);
  requests[1].resolve('latest-jpeg');await second;
  assert.equal(context.state.nfcProfile.photoData,'latest-jpeg');
  assert.equal(elements.get('nfcContinueBtn').disabled,false);
});

test('switching to another pet during decoding never overwrites its photo',async()=>{
  const {context,requests,elements}=setup();
  const initial=context.state.nfcProfile;
  const pending=context.queueNfcPhoto('first-pet');await tick();
  context.state.nfcProfile={photoData:'second-pet'};
  requests[0].resolve('late-first-pet-jpeg');await pending;
  assert.equal(initial.photoData,'saved-photo');
  assert.equal(context.state.nfcProfile.photoData,'second-pet');
  assert.equal(context.rendered,0);
  assert.equal(elements.get('nfcContinueBtn').disabled,false);
});

test('decode errors retain the confirmed photo and restore the chooser',async()=>{
  const {context,requests,elements,alerts}=setup();
  const pending=context.queueNfcPhoto('bad-image');await tick();
  requests[0].reject(new Error('Please choose a readable photo.'));await pending;
  assert.equal(context.state.nfcProfile.photoData,'saved-photo');
  assert.equal(elements.get('nfcContinueBtn').disabled,false);
  assert.equal(elements.get('nfcPhotoInput').disabled,false);
  assert.deepEqual(alerts,['Please choose a readable photo.']);
});

test('leaving the profile page discards a late confirmation',async()=>{
  const {context,requests,elements}=setup();
  const pending=context.queueNfcPhoto('new-photo');await tick();
  elements.get('petProfile').active=false;
  requests[0].resolve('late-jpeg');await pending;
  assert.equal(context.state.nfcProfile.photoData,'saved-photo');
  assert.equal(context.rendered,0);
  assert.equal(elements.get('nfcContinueBtn').disabled,false);
});

test('focus returns only after the upload control is enabled and never scrolls a different page',async()=>{
  for(const remainOnPage of [true,false]){
    const {context,requests,elements}=setup();
    const trigger=elements.get('nfcPhotoInput');
    const calls=[];
    trigger.isConnected=true;
    trigger.getClientRects=()=>[{}];
    trigger.focus=options=>calls.push({disabled:trigger.disabled,preventScroll:options.preventScroll});
    context.document.activeElement=trigger;
    const pending=context.queueNfcPhoto('new-photo');await tick();
    elements.get('petProfile').active=remainOnPage;
    requests[0].resolve(null);await pending;
    assert.deepEqual(calls,remainOnPage?[{disabled:false,preventScroll:true}]:[]);
  }
});

test('reopening a photo passes the saved image and selected language to the editor',async()=>{
  const {context,edits,requests}=setup('saved-photo','zh-Hant');
  const pending=context.queueNfcPhoto(context.state.nfcProfile.photoData);await tick();
  assert.equal(edits[0].input,'saved-photo');
  assert.equal(edits[0].options.locale,'zh-Hant');
  requests[0].resolve(null);await pending;
});
