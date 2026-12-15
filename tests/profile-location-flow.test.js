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
  if(options.clipboard) navigator.clipboard=options.clipboard;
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
  const cases=[{code:1,state:'denied',text:/下方步驟開啟定位/},
    {code:2,state:'unavailable',text:/定位服務及網絡/},{code:3,state:'timeout',text:/定位逾時/}];
  for(const scenario of cases){
    const app=setup({language:'zh-Hant'});await tick();
    app.button.onclick();app.geo[0].error({code:scenario.code});await tick();
    assert.equal(app.panel.dataset.locationState,scenario.state);
    assert.match(app.status.textContent,scenario.text);
    assert.equal(app.button.disabled,false);
    assert.equal(app.locationRequests().length,0);
    assert.equal(app.saved().shared,undefined);
    assert.equal(helpOf(app).open,true);
    assert.equal(helpOf(app).hidden,false);
    app.button.onclick();
    assert.equal(app.geo.length,2,'a visitor can retry after changing browser permissions');
    assert.equal(helpOf(app).hidden,true,'settings help gets out of the way while retrying');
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
    assert.equal(helpOf(app).open,true);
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

test('iPhone Chrome denial explains the actual iOS controls in both languages without fake settings links',async()=>{
  for(const language of ['en','zh-Hant']) {
    const app=setup({language,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 CriOS/143.0.7499.101 Mobile/15E148 Safari/604.1'});
    await tick();app.button.onclick();app.geo[0].error({code:1});
    const help=helpOf(app),text=textOf(help),links=descendants(help).filter(node=>node.tagName==='a');
    assert.equal(help.dataset.device,'ios-chrome');
    assert.equal(help.open,true);
    assert.match(text,/Chrome/);
    assert.match(text,language==='en'?/Privacy & Security → Location Services/:/定位服務/);
    assert.match(text,language==='en'?/While Using the App/:/使用 App 期間/);
    assert.match(text,language==='en'?/cannot open iPhone Settings/:/不能直接打開 iPhone/);
    assert.match(text,language==='en'?/no website permission control/:/沒有可調整的網站定位選項/);
    assert.match(text,/Safari/);
    assert.equal(links.length,1);
    assert.match(links[0].href,/^https:\/\/support\.google\.com\/chrome\/answer\/142065\?co=GENIE.Platform%3DiOS/);
    assert.equal(links[0].rel,'noopener noreferrer');
    assert.equal(app.locationRequests().length,0);
    assert.doesNotMatch(source,/App-prefs:|prefs:root|app-settings:|intent:\/\//i);
  }
});

test('Safari, desktop-style iPad, Android Chrome and in-app browsers receive matching permission steps',async()=>{
  const cases=[
    {userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/18.7 Mobile/15E148 Safari/604.1',device:'ios-safari',expected:/Safari Websites.*Website Settings → Location/s},
    {userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/18.7 Safari/605.1.15',platform:'MacIntel',maxTouchPoints:5,device:'ios-safari',expected:/iPhone \/ iPad/},
    {userAgent:'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36',device:'android-chrome',expected:/Chrome.*Site settings → Location/s},
    {userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 MicroMessenger/8.0.65',device:'ios-other',expected:/inside another app.*open Safari/s},
    {userAgent:'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36 MicroMessenger/8.0.65',device:'android-other',expected:/inside another app.*open it in Chrome/s},
    {userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36',device:'desktop',expected:/computer’s Privacy \/ Location settings/}
  ];
  for(const scenario of cases) {
    const app=setup(scenario);await tick();app.button.onclick();app.geo[0].error({code:2});
    const help=helpOf(app);
    assert.equal(help.dataset.device,scenario.device);
    assert.match(textOf(help),scenario.expected);
    assert.equal(app.locationRequests().length,0);
  }
});

test('settings-help retry still requests native location in the same click and disappears after delivery',async()=>{
  const app=setup();await tick();app.button.onclick();app.geo[0].error({code:1});
  const help=helpOf(app),retry=descendants(help).find(node=>node.tagName==='button'&&/I enabled location/.test(node.textContent));
  retry.onclick();
  assert.equal(app.geo.length,2,'help retry must call getCurrentPosition before returning');
  assert.equal(help.hidden,true);
  retry.onclick();
  assert.equal(app.geo.length,2,'an additional click during lookup cannot start another request');
  app.geo[1].error({code:1});
  assert.equal(helpOf(app),help,'repeat failures reuse one help panel');
  assert.equal(help.hidden,false);
  retry.onclick();app.geo[2].success(allowedPosition());await tick();
  assert.equal(app.panel.dataset.locationState,'sent');
  assert.equal(help.hidden,true);
  assert.equal(app.locationRequests().length,1);
});

test('copy profile link preserves the complete URL and never requests or shares location',async()=>{
  const href='https://www.8tsun8.com/p/lulu-'+slug+'?lang=zh-Hant&source=tag%20scan&v=2#emergency';
  const copied=[];
  const app=setup({href,clipboard:{writeText:async value=>{copied.push(value);}},unsupported:true});
  await tick();app.button.onclick();
  const nodes=descendants(helpOf(app)),copy=nodes.find(node=>node.tagName==='button'&&/Copy profile link/.test(node.textContent));
  await copy.onclick();
  assert.deepEqual(copied,[href]);
  assert.match(nodes.find(node=>node.id==='share-scan-copy-status').textContent,/Link copied/);
  assert.equal(app.geo.length,0);
  assert.equal(app.locationRequests().length,0);
});

test('clipboard unavailable or blocked reveals a selectable full profile URL instead of claiming success',async()=>{
  for(const clipboard of [undefined,{writeText:async()=>{throw new Error('denied');}}]) {
    const app=setup({clipboard,unsupported:true});await tick();app.button.onclick();
    const nodes=descendants(helpOf(app)),copy=nodes.find(node=>node.tagName==='button'&&/Copy profile link/.test(node.textContent)),input=nodes.find(node=>node.tagName==='input');
    await copy.onclick();
    assert.equal(input.hidden,false);
    assert.equal(input.readOnly,true);
    assert.equal(input.value,app.context.location.href);
    assert.equal(input.focused,true);
    assert.equal(input.selected,true);
    assert.match(nodes.find(node=>node.id==='share-scan-copy-status').textContent,/Copy the selected link/);
    assert.equal(app.geo.length,0);
    assert.equal(app.locationRequests().length,0);
  }
});
