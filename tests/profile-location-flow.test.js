'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const source=fs.readFileSync(require.resolve('../assets/tsun-profile-scan.js'),'utf8');
const slug='8F88C0FFEE88';
const visitId='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const response=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data});
const allowedPosition=()=>({coords:{latitude:22.28012,longitude:114.18913,accuracy:12.4},timestamp:Date.now()});
function element() {
  return {textContent:'',disabled:false,hidden:false,dataset:{},attributes:{},children:[],
    setAttribute(name,value){this.attributes[name]=value;},
    append(...children){this.children.push(...children);},
    replaceChildren(...children){this.children=children;}};
}
function setup(options={}) {
  const panel=element(),button=element(),status=element(),samples=element(),sampleBody=element(),summary=element(),small=element();
  panel.hidden=true;
  panel.querySelector=selector=>({button,'[role=status]':status,details:samples,small}[selector]);
  samples.querySelector=selector=>({div:sampleBody,summary}[selector]);
  const storage=new Map(),requests=[],geo=[],events={};
  if(options.saved) storage.set('tsun.profile.scan.'+slug,JSON.stringify(options.saved));
  const navigator={};
  if(!options.unsupported) navigator.geolocation={getCurrentPosition(success,error,config){
    geo.push({success,error,config});
    if(options.geolocationThrow) throw options.geolocationThrow;
  }};
  const window={isSecureContext:!options.insecure,addEventListener(name,handler){events[name]=handler;}};
  window.top=window.self=window;
  const context={window,navigator,location:{pathname:'/p/test-'+slug},
    document:{visibilityState:'visible',getElementById:()=>panel,createElement:()=>element(),createTextNode:text=>({textContent:text}),addEventListener(){}},
    sessionStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},
    crypto:{randomUUID:()=>visitId},Intl,Date,Promise,Error,
    setTimeout:callback=>queueMicrotask(callback),
    fetch:async(url,config)=>{
      const body=JSON.parse(config.body);
      requests.push({url,config,body});
      return options.fetch?options.fetch(body,requests):response({available:true,delivered:true});
    }};
  vm.createContext(context);vm.runInContext(source,context);
  window.startProfileScan(slug,options.language||'en');
  return {context,panel,button,status,requests,geo,storage,events,
    saved:()=>JSON.parse(storage.get('tsun.profile.scan.'+slug)),
    locationRequests:()=>requests.filter(request=>request.body.kind==='location')};
}

test('opening a profile sends only an open notice; clicking requests location synchronously',async()=>{
  const app=setup();await tick();
  assert.equal(app.geo.length,0);
  assert.equal(app.requests.length,1);
  assert.equal(app.requests[0].body.kind,'open');
  assert.equal('latitude' in app.requests[0].body,false);
  assert.equal(app.panel.hidden,false);
  assert.match(app.status.textContent,/If your browser asks/);
  app.button.onclick();
  assert.equal(app.geo.length,1,'native geolocation must be called before the click handler returns');
  assert.equal(app.button.disabled,true);
  assert.equal(app.panel.dataset.locationState,'locating');
  assert.equal(app.locationRequests().length,0);
  assert.equal(app.geo[0].config.maximumAge,0);
  assert.equal(app.geo[0].config.timeout,15000);
});

test('denied, unavailable and timeout are distinct, actionable, and never send coordinates',async()=>{
  const cases=[{code:1,state:'denied',text:/網站設定及手機定位設定/},
    {code:2,state:'unavailable',text:/定位服務及網絡/},{code:3,state:'timeout',text:/定位逾時/}];
  for(const scenario of cases){
    const app=setup({language:'zh-Hant'});await tick();
    app.button.onclick();app.geo[0].error({code:scenario.code});await tick();
    assert.equal(app.panel.dataset.locationState,scenario.state);
    assert.match(app.status.textContent,scenario.text);
    assert.equal(app.button.disabled,false);
    assert.equal(app.locationRequests().length,0);
    assert.equal(app.saved().shared,undefined);
    app.button.onclick();
    assert.equal(app.geo.length,2,'a visitor can retry after changing browser permissions');
  }
});

test('unsupported or insecure browsers explain the limitation without attempting location',async()=>{
  for(const scenario of [{unsupported:true,state:'unsupported'},{insecure:true,state:'insecure'}]){
    const app=setup(scenario);await tick();app.button.onclick();
    assert.equal(app.panel.dataset.locationState,scenario.state);
    assert.equal(app.geo.length,0);
    assert.equal(app.locationRequests().length,0);
    assert.equal(app.button.disabled,false);
    assert.match(app.status.textContent,/browser|Safari/);
  }
});

test('an allowed position is sent with accuracy and time, and only an accepted receipt says sent',async()=>{
  const app=setup();await tick();const position=allowedPosition();
  app.button.onclick();app.geo[0].success(position);await tick();
  const [request]=app.locationRequests();
  assert.equal(request.url,'/api/order-email?profileScan=1');
  assert.equal(request.config.method,'POST');
  assert.equal(request.body.latitude,position.coords.latitude);
  assert.equal(request.body.longitude,position.coords.longitude);
  assert.equal(request.body.accuracy,position.coords.accuracy);
  assert.equal(request.body.timestamp,position.timestamp);
  assert.equal(request.body.visit,visitId);
  assert.equal(request.body.slug,slug);
  assert.equal(app.panel.dataset.locationState,'sent');
  assert.equal(app.saved().shared,true);
  assert.equal(app.saved().submitted,undefined);
  assert.equal(app.button.disabled,true);
  assert.doesNotMatch([...app.storage.values()].join(''),/latitude|longitude|22\.28012|114\.18913/);
});

test('double taps during location lookup or delivery cannot create another location submission',async()=>{
  let accept;
  const app=setup({fetch:body=>body.kind==='open'?response({available:true,delivered:true}):new Promise(resolve=>{accept=resolve;})});
  await tick();app.button.onclick();app.button.onclick();
  assert.equal(app.geo.length,1);
  app.geo[0].success(allowedPosition());await tick();
  assert.equal(app.panel.dataset.locationState,'sending');
  app.button.onclick();
  assert.equal(app.geo.length,1);
  assert.equal(app.locationRequests().length,1);
  accept(response({available:true,delivered:true}));await tick();
  app.button.onclick();
  assert.equal(app.locationRequests().length,1);
});

test('a queued email stays queued and retry uses the same allowed position and visit',async()=>{
  let delivered=false;
  const app=setup({fetch:body=>body.kind==='open'?response({available:true,delivered:true}):response({available:true,delivered},delivered?200:202)});
  await tick();app.button.onclick();app.geo[0].success(allowedPosition());await tick();
  assert.equal(app.panel.dataset.locationState,'queued');
  assert.equal(app.saved().shared,undefined);
  assert.equal(app.saved().queued,true);
  assert.equal(app.button.disabled,false);
  assert.match(app.status.textContent,/waiting to be sent/);
  const before=app.locationRequests().map(request=>request.config.body);
  assert.equal(before.length,3);
  assert.equal(new Set(before).size,1);
  delivered=true;app.button.onclick();await tick();
  assert.equal(app.geo.length,1,'retrying email must not obtain a different location');
  assert.equal(app.locationRequests().at(-1).config.body,before[0]);
  assert.equal(app.panel.dataset.locationState,'sent');
  assert.equal(app.saved().queued,undefined);
  assert.equal(app.saved().submitted,undefined);
});

test('failed delivery can be retried without another permission request or false success',async()=>{
  let offline=true;
  const app=setup({fetch:body=>{
    if(body.kind==='open') return response({available:true,delivered:true});
    if(offline) throw new Error('offline');
    return response({available:true,delivered:true});
  }});
  await tick();app.button.onclick();app.geo[0].success(allowedPosition());await tick();
  assert.equal(app.panel.dataset.locationState,'send-error');
  assert.equal(app.saved().shared,undefined);
  assert.equal(app.saved().queued,undefined);
  assert.equal(app.saved().submitted,true);
  assert.equal(app.button.disabled,false);
  assert.match(app.status.textContent,/could not confirm/);
  const original=app.locationRequests()[0].config.body;
  offline=false;app.button.onclick();await tick();
  assert.equal(app.geo.length,1);
  assert.equal(app.locationRequests().at(-1).config.body,original);
  assert.equal(app.panel.dataset.locationState,'sent');
});

test('rate limiting and an unavailable owner are never reported as a sent email',async()=>{
  for(const failure of [response({error:'try_later'},429),response({available:false})]){
    const app=setup({fetch:body=>body.kind==='open'?response({available:true,delivered:true}):failure});
    await tick();app.button.onclick();app.geo[0].success(allowedPosition());await tick();
    assert.equal(app.panel.dataset.locationState,'send-error');
    assert.equal(app.locationRequests().length,1);
    assert.equal(app.saved().shared,undefined);
    assert.equal(app.button.disabled,false);
  }
});

test('preview capture never claims or persists real email delivery',async()=>{
  const app=setup({fetch:()=>response({available:true,delivered:true,capture:true})});
  await tick();app.button.onclick();app.geo[0].success(allowedPosition());await tick();
  assert.equal(app.panel.dataset.locationState,'preview');
  assert.match(app.status.textContent,/No real email was sent/);
  assert.equal(app.saved().shared,undefined);
  assert.equal(app.saved().submitted,undefined);
  assert.equal(app.button.disabled,true);
});

test('a lost response leaves a coordinate-free receipt marker, so reload cannot share a different GPS fix for that receipt',async()=>{
  let firstSubmission;
  const app=setup({fetch:body=>{
    if(body.kind==='open') return response({available:true,delivered:true});
    firstSubmission ||= body;
    throw new Error('response lost after acceptance');
  }});
  await tick();app.button.onclick();app.geo[0].success(allowedPosition());await tick();
  assert.ok(firstSubmission);
  assert.equal(app.saved().submitted,true);
  assert.equal(app.saved().shared,undefined);
  assert.doesNotMatch([...app.storage.values()].join(''),/latitude|longitude|22\.28012|114\.18913/);
  const refreshed=setup({saved:app.saved()});await tick();refreshed.button.onclick();
  assert.equal(refreshed.panel.dataset.locationState,'unconfirmed');
  assert.equal(refreshed.button.disabled,true);
  assert.equal(refreshed.geo.length,0);
  assert.equal(refreshed.locationRequests().length,0);
  assert.match(refreshed.status.textContent,/could not be confirmed/);
});

test('a refreshed shared or queued visit does not collect a new location for the same receipt',async()=>{
  for(const state of ['shared','queued']){
    const app=setup({saved:{id:visitId,created:Date.now(),[state]:true,samples:{}}});await tick();
    app.button.onclick();
    assert.equal(app.geo.length,0);
    assert.equal(app.locationRequests().length,0);
    assert.equal(app.button.disabled,true);
    assert.equal(app.panel.dataset.locationState,state==='shared'?'sent':'queued');
    if(state==='queued') assert.match(app.status.textContent,/waiting to be sent/);
  }
});

test('invalid browser coordinates and synchronous security errors cannot send a location',async()=>{
  const app=setup();await tick();app.button.onclick();
  app.geo[0].success({coords:{latitude:null,longitude:114.1,accuracy:3},timestamp:Date.now()});await tick();
  assert.equal(app.panel.dataset.locationState,'unavailable');
  assert.equal(app.locationRequests().length,0);
  assert.equal(app.button.disabled,false);
  const blocked=setup({geolocationThrow:{name:'SecurityError'}});await tick();blocked.button.onclick();
  assert.equal(blocked.panel.dataset.locationState,'denied');
  assert.equal(blocked.button.disabled,false);
  assert.equal(blocked.locationRequests().length,0);
});
