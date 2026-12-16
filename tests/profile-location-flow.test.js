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
function element(tagName='') {
  return {tagName,textContent:'',disabled:false,hidden:false,dataset:{},attributes:{},children:[],
    setAttribute(name,value){this.attributes[name]=value;},
    append(...children){this.children.push(...children);},
    replaceChildren(...children){this.children=children;},
    focus(){this.focused=true;},select(){this.selected=true;}};
}
const descendants=node=>[node,...node.children.flatMap(descendants)];
const textOf=node=>node.textContent+' '+node.children.map(textOf).join(' ');
const helpOf=app=>app.panel.children.find(node=>node.id==='share-scan-location-help');
function setup(options={}) {
  const panel=element(),button=element(),status=element(),samples=element(),sampleBody=element(),summary=element(),small=element();
  panel.hidden=true;
  panel.querySelector=selector=>({button,'[role=status]':status,details:samples,small}[selector]);
  samples.querySelector=selector=>({div:sampleBody,summary}[selector]);
  const storage=new Map(),requests=[],geo=[],events={};
  if(options.saved) storage.set('tsun.profile.scan.'+slug,JSON.stringify(options.saved));
  const navigator={userAgent:options.userAgent||'',platform:options.platform||'',maxTouchPoints:options.maxTouchPoints||0};
  if(!options.unsupported) navigator.geolocation={getCurrentPosition(success,error,config){
    geo.push({success,error,config});
    if(options.geolocationThrow) throw options.geolocationThrow;
  }};
  const window={isSecureContext:!options.insecure,addEventListener(name,handler){events[name]=handler;}};
  window.top=window.self=window;
  const context={window,navigator,location:{pathname:'/p/test-'+slug,href:options.href||'https://www.8tsun8.com/p/test-'+slug+'?lang=en'},
    document:{visibilityState:'visible',getElementById:()=>panel,createElement:tagName=>element(tagName),createTextNode:text=>({textContent:text,children:[]}),addEventListener(){}},
    sessionStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},
    crypto:{randomUUID:()=>visitId},Intl,Date,Promise,Error,
    setTimeout:callback=>queueMicrotask(callback),
    fetch:async(url,config)=>{
      const body=JSON.parse(config.body);
      requests.push({url,config,body});
      return options.fetch?options.fetch(body,requests):response({available:true,delivered:true});
    }};
  vm.createContext(context);
  if(options.prepare) options.prepare(context);
  vm.runInContext(source,context);
  window.startProfileScan(slug,options.language||'en');
  return {context,panel,button,status,requests,geo,storage,events,
    saved:()=>JSON.parse(storage.get('tsun.profile.scan.'+slug)),
    locationRequests:()=>requests.filter(request=>request.body.kind==='location')};
}

test('opening a profile sends only an open notice; clicking requests location synchronously',async()=>{
  const app=setup();
  assert.equal(app.panel.hidden,false,'the share action is visible before the opening notice resolves');
  assert.equal(typeof app.button.onclick,'function');
  await tick();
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
  const cases=[{code:1,state:'denied',text:/允許定位後重試/},
    {code:2,state:'unavailable',text:/開啟定位服務後重試/},{code:3,state:'timeout',text:/定位逾時/}];
  for(const scenario of cases){
    const app=setup({language:'zh-Hant'});await tick();
    app.button.onclick();app.geo[0].error({code:scenario.code});await tick();
    assert.equal(app.panel.dataset.locationState,scenario.state);
    assert.match(app.status.textContent,scenario.text);
    assert.equal(app.button.disabled,false);
    assert.equal(app.locationRequests().length,0);
    assert.equal(app.saved().shared,undefined);
    if(scenario.code===3) assert.equal(helpOf(app),undefined);
    else {assert.notEqual(helpOf(app).tagName,'details');assert.equal(helpOf(app).hidden,false);}
    app.button.onclick();
    assert.equal(app.geo.length,2,'a visitor can retry after changing browser permissions');
    if(helpOf(app)) assert.equal(helpOf(app).hidden,true,'settings help gets out of the way while retrying');
  }
});

test('unsupported or insecure browsers explain the limitation without attempting location',async()=>{
  for(const scenario of [{unsupported:true,state:'unsupported'},{insecure:true,state:'insecure'}]){
    const app=setup(scenario);await tick();app.button.onclick();
    assert.equal(app.panel.dataset.locationState,scenario.state);
    assert.equal(app.geo.length,0);
    assert.equal(app.locationRequests().length,0);
    assert.equal(app.button.disabled,false);
    assert.match(app.status.textContent,/Safari|HTTPS/);
    assert.equal(helpOf(app),undefined);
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

test('a pending opening notice does not delay the share button or its native permission request',async()=>{
  let resolveOpen;
  const app=setup({fetch:body=>body.kind==='open'?new Promise(resolve=>{resolveOpen=resolve;}):response({available:true,delivered:true})});
  assert.equal(app.panel.hidden,false);
  assert.equal(app.panel.dataset.locationState,'idle');
  assert.equal(app.geo.length,0,'opening the page must not request location');
  app.button.onclick();
  assert.equal(app.geo.length,1,'native request starts in the click, even while the open notice is pending');
  app.geo[0].success(allowedPosition());await tick();
  assert.equal(app.panel.dataset.locationState,'sending');
  assert.equal(app.locationRequests().length,0,'owner availability is still checked before location delivery');
  resolveOpen(response({available:true}));await tick();
  assert.equal(app.panel.dataset.locationState,'sent');
  assert.equal(app.locationRequests().length,1);
});

test('a failed opening notice leaves the action visible and retryable without claiming location delivery',async()=>{
  const app=setup({fetch:()=>{throw new Error('offline');}});
  assert.equal(app.panel.hidden,false);
  await tick();
  assert.equal(app.panel.hidden,false);
  app.button.onclick();
  assert.equal(app.geo.length,1);
  app.geo[0].success(allowedPosition());await tick();
  assert.equal(app.panel.dataset.locationState,'send-error');
  assert.equal(app.button.disabled,false);
  assert.equal(app.locationRequests().length,0);
  assert.equal(app.saved().shared,undefined);
  assert.equal(app.saved().submitted,undefined);
});

test('a visible share action cannot send a location when the owner is unavailable',async()=>{
  const app=setup({fetch:()=>response({available:false})});
  assert.equal(app.panel.hidden,false);await tick();
  app.button.onclick();assert.equal(app.geo.length,1);
  app.geo[0].success(allowedPosition());await tick();
  assert.equal(app.panel.dataset.locationState,'send-error');
  assert.equal(app.locationRequests().length,0);
  assert.equal(app.saved().shared,undefined);
});

test('iPhone Chrome failure immediately shows short authorization steps in both languages',async()=>{
  for(const language of ['en','zh-Hant']) {
    const app=setup({language,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 CriOS/143.0.7499.101 Mobile/15E148 Safari/604.1'});
    await tick();app.button.onclick();app.geo[0].error({code:1});
    const help=helpOf(app),nodes=descendants(help),hint=help;
    assert.equal(help.dataset.device,'ios-chrome');
    assert.notEqual(help.tagName,'details','authorization steps must not require another tap to reveal');
    assert.equal(help.hidden,false);
    assert.match(hint.textContent,/Chrome/);
    assert.match(hint.textContent,language==='en'?/Location Services: On/:/定位服務：開啟/);
    assert.match(hint.textContent,language==='en'?/While Using the App/:/使用 App 期間/);
    assert.match(hint.textContent,/Safari/);
    assert.ok(hint.textContent.length<(language==='en'?160:80),'the visible authorization steps stay compact');
    assert.ok(hint.textContent.split('\n').length<=2);
    assert.ok(app.status.textContent.length<65,'the failure stays one short sentence');
    assert.equal(nodes.filter(node=>['details','summary','button','input','a','ol'].includes(node.tagName)).length,0,'instructions are visible without a toggle or secondary controls');
    assert.equal(app.locationRequests().length,0);
    assert.doesNotMatch(source,/App-prefs:|prefs:root|app-settings:|intent:\/\//i);
  }
});

test('other devices immediately show at most two compact authorization paths',async()=>{
  const cases=[
    {userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/18.7 Mobile/15E148 Safari/604.1',device:'ios-safari',expected:/Safari → Page Menu → Website Settings → Location/},
    {userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/18.7 Safari/605.1.15',platform:'MacIntel',maxTouchPoints:5,device:'ios-safari',expected:/Safari/},
    {userAgent:'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36',device:'android-chrome',expected:/Chrome → Site settings → Location → 8tsun8.com/},
    {userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 MicroMessenger/8.0.65',device:'ios-other',expected:/Open this page in Safari/},
    {userAgent:'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36 MicroMessenger/8.0.65',device:'android-other',expected:/Open this page in Chrome/},
    {userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36',device:'desktop',expected:/Browser site settings → Location/}
  ];
  for(const scenario of cases) for(const language of ['en','zh-Hant']) {
    const app=setup({...scenario,language});await tick();app.button.onclick();app.geo[0].error({code:2});
    const help=helpOf(app),hint=help;
    assert.equal(help.dataset.device,scenario.device);
    assert.equal(help.hidden,false);
    assert.notEqual(help.tagName,'details');
    if(language==='en') assert.match(hint.textContent,scenario.expected);
    assert.ok(hint.textContent.length<(language==='en'?160:80));
    assert.ok(hint.textContent.split('\n').length<=2);
    if(scenario.device==='ios-safari') assert.match(hint.textContent,language==='en'?/Location Services: On; Safari Websites: While Using the App/:/定位服務：開啟；Safari 網站：使用 App 期間/);
    if(scenario.device==='android-chrome') assert.match(hint.textContent,language==='en'?/Android Settings → Location: On; Apps → Chrome → Permissions → Location: Allow/:/手機設定 → 位置：開啟；Chrome App 權限 → 位置：允許/);
    assert.equal(app.locationRequests().length,0);
  }
});

test('the primary retry remains synchronous, shows instructions on failure and hides them after delivery',async()=>{
  const app=setup();await tick();app.button.onclick();app.geo[0].error({code:1});
  const help=helpOf(app);
  app.button.onclick();
  assert.equal(app.geo.length,2,'primary retry must call getCurrentPosition before returning');
  assert.equal(help.hidden,true);
  app.button.onclick();
  assert.equal(app.geo.length,2,'an additional click during lookup cannot start another request');
  app.geo[1].error({code:1});
  assert.equal(helpOf(app),help,'repeat failures reuse one help entry');
  assert.equal(help.hidden,false);assert.notEqual(help.tagName,'details');
  app.button.onclick();app.geo[2].success(allowedPosition());await tick();
  assert.equal(app.panel.dataset.locationState,'sent');
  assert.equal(help.hidden,true);
  assert.equal(app.locationRequests().length,1);
});

test('viewing a saved profile suppresses an automatic scan only in the intended tab',async()=>{
  const helper=fs.readFileSync(require.resolve('../assets/tsun-profile-url.js'),'utf8');
  const origin='https://www.8tsun8.com';
  const canonical=origin+'/p/lucky-'+slug+'?base=green1';
  const handoffs=new Map(), timers=[];
  const localStorage={
    getItem:k=>handoffs.get(k)||null, setItem:(k,v)=>handoffs.set(k,v), removeItem:k=>handoffs.delete(k)
  };
  const parent={URL, location:new URL(origin+'/owner.html'),localStorage,
    crypto:{randomUUID:()=>visitId},setTimeout:fn=>timers.push(fn)};
  vm.runInNewContext(helper,parent);
  const handlers={};
  const link={href:canonical,addEventListener:(name,handler)=>{handlers[name]=handler}};
  parent.TsunProfileUrl.bindOwnerView(link);
  assert.equal(link.href,canonical);
  handlers.click({currentTarget:link,button:0});
  const clicked=link.href;
  assert.match(clicked,/#owner-view-/);
  timers.shift()();
  assert.equal(link.href,canonical);
  const history={state:null,replaceState(newState,_,href){this.state=newState;this.url=href}};
  function view(href,type='navigate'){
    return setup({prepare(ctx){
      ctx.URL=URL;ctx.history=history;
      ctx.location=new URL(href);ctx.localStorage=localStorage;
      ctx.window.performance={getEntriesByType:()=>[{type}]};
      vm.runInContext(helper,ctx);
      ctx.window.TsunProfileUrl=ctx.TsunProfileUrl;
    }});
  }
  const owner=view(clicked);
  assert.equal(owner.requests.length,0);
  assert.equal(owner.events.online,undefined);
  assert.equal(handoffs.size,0);
  assert.equal(history.url,canonical);
  assert.equal(view(canonical,'reload').requests.length,0);
  assert.equal(view(canonical).requests[0].body.kind,'open');
  assert.equal(view(clicked).requests[0].body.kind,'open');
  owner.button.onclick();
  owner.geo[0].success(allowedPosition());
  await tick();
  assert.deepEqual(owner.requests.map(r=>r.body.kind),['open','location']);
  assert.equal(owner.panel.dataset.locationState,'sent');
});
