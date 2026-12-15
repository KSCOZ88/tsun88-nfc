'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const {randomUUID}=require('node:crypto');
const copy=value=>JSON.parse(JSON.stringify(value));
const recoverySource=readFileSync(join(__dirname,'../assets/tsun-payment-recovery.js'),'utf8');
const choicesSource=readFileSync(join(__dirname,'../assets/tsun-payment-method-choice.js'),'utf8');

function draft(overrides={}){
 return {id:'TS-RECOVERY-OLD',customerEmail:'original@example.com',status:'待付款',language:'en',
  items:[{petName:'Lucky',baseVariant:'blue',decorItems:{front:[{id:'star'}],back:[]},nfcProfile:{breed:'Beagle'}}],
  nfcProfile:{breed:'Beagle'},shipName:'Alex',shipPhone:'51234567',shipAddress:'8 Test Street',
  nfcPreparedBeforePayment:true,...overrides};
}

function browser(order=draft(),options={}){
 const elements=[],listeners=new Map(),requests=[],writes=[],notices=[],toasts=[],screens=[],nfcCalls=[],fileCalls=[],notifyCalls=[],redirects=[];
 let document;
 class Element{
  constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.parentNode=null;this.listeners=new Map();
   this.style={};this.dataset={};this.attributes={};this.className='';this.hidden=false;this.disabled=false;this.readOnly=false;this.value='';this.textContent='';this.id='';elements.push(this);
   this.classList={contains:name=>this.className.split(/\s+/).includes(name),
    add:(...names)=>{this.className=[...new Set([...this.className.split(/\s+/).filter(Boolean),...names])].join(' ');},
    remove:(...names)=>{this.className=this.className.split(/\s+/).filter(name=>!names.includes(name)).join(' ');},
    toggle:(name,force)=>{const add=force===undefined?!this.classList.contains(name):force;add?this.classList.add(name):this.classList.remove(name);return add;}};
  }
  get parentElement(){return this.parentNode;}
  get nextElementSibling(){if(!this.parentNode)return null;return this.parentNode.children[this.parentNode.children.indexOf(this)+1]||null;}
  append(...children){for(const child of children){child.remove();child.parentNode=this;this.children.push(child);}}
  insertBefore(child,before){child.remove();child.parentNode=this;const index=this.children.indexOf(before);this.children.splice(index<0?this.children.length:index,0,child);}
  before(child){this.parentNode?.insertBefore(child,this);}
  after(child){this.parentNode?.insertBefore(child,this.nextElementSibling);}
  remove(){if(this.parentNode){const index=this.parentNode.children.indexOf(this);if(index>=0)this.parentNode.children.splice(index,1);this.parentNode=null;}}
  replaceChildren(...children){for(const child of [...this.children])child.remove();this.append(...children);}
  closest(selector){for(let node=this;node;node=node.parentNode)if(selector[0]==='#'&&node.id===selector.slice(1))return node;return null;}
  setAttribute(name,value){this.attributes[name]=String(value);if(name==='id')this.id=String(value);}
  getAttribute(name){return this.attributes[name];}
  removeAttribute(name){delete this.attributes[name];delete this[name];}
  addEventListener(type,fn){const list=this.listeners.get(type)||[];list.push(fn);this.listeners.set(type,list);}
  async fire(type='click'){if(type==='click'&&this.disabled)return;const event={type,target:this,preventDefault(){},stopImmediatePropagation(){}};
   await Promise.all((this.listeners.get(type)||[]).map(fn=>fn(event)));}
  click(){return this.fire('click');}
  focus(){document.activeElement=this;}
  select(){this.selected=true;}
  scrollIntoView(){}
  checkValidity(){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.value);}
  reportValidity(){}
  showModal(){this.open=true;}
  close(){this.open=false;}
 }
 const root=new Element('html'),head=new Element('head'),body=new Element('body');root.lang='en';root.append(head,body);
 document={documentElement:root,head,body,readyState:'complete',visibilityState:'visible',title:'8TSUN8',
  createElement:tag=>new Element(tag),getElementById:id=>elements.find(element=>element.id===id&&(element.parentNode||element===root))||null,
  querySelectorAll:()=>[],addEventListener(type,fn){const list=listeners.get('document:'+type)||[];list.push(fn);listeners.set('document:'+type,list);}};
 function add(tag,id,parent=body){const element=new Element(tag);element.id=id;parent.append(element);return element;}
 const checkout=add('section','checkout');checkout.className='active';
 add('span','tsunPaymentHelp',checkout);
 const paypal=add('div','paypalPaymentPanel',checkout),stripe=add('div','stripePaymentPanel',checkout),airwallex=add('div','airwallexPaymentPanel',checkout);
 add('button','paypalPayBtn',paypal);add('button','stripePayBtn',stripe);add('button','airwallexPayBtn',airwallex);add('button','airwallexRecoverBtn',airwallex);
 const email=add('input','customerEmail',checkout);email.value=order.customerEmail;
 const success=add('section','orderSuccess'),completeAnchor=add('div','completeAnchor',success);add('button','completeOrderBtn',completeAnchor);
 const modal=add('div','paymentSuccessModal',success);modal.hidden=true;add('p','paymentSuccessMethod',modal);add('button','paymentSuccessContinue',modal);
 const location={origin:'https://www.8tsun8.com',hostname:'www.8tsun8.com',pathname:'/',hash:'',search:options.search||'',assign:url=>redirects.push(url)};
 const window={TsunI18n:{locale:options.locale||'en'},scrollTo(){},addEventListener(type,fn){const list=listeners.get('window:'+type)||[];list.push(fn);listeners.set('window:'+type,list);},
  dispatchEvent(event){for(const fn of listeners.get('window:'+event.type)||[])fn(event);return true;}};
 const counts={createdNfc:0,receipt:0,airwallex:0};
 const context=vm.createContext({window,document,location,URL,URLSearchParams,console,Map,Date,Promise,Buffer,
  Event:class{constructor(type){this.type=type;}},crypto:{randomUUID},navigator:{userAgent:'desktop mock',platform:'Linux',maxTouchPoints:0,...options.navigator},
  AbortSignal:{timeout:()=>({})},MutationObserver:class{observe(){}disconnect(){}},setTimeout:()=>1,clearTimeout(){},
  currentOrder:order,cartDesigns:order.items,currentCartIndex:0,state:{customerEmail:order.customerEmail,nfcProfile:{breed:'Beagle'}},
  LOCAL_FILE_REVIEW:false,PROFILE_PREVIEW_MODE:false,MERCHANT_ORDER_MODE:true,
  AIRWALLEX_TEST_CHECKOUT:false,AIRWALLEX_FPS_MERCHANT_TEST:false,
  PAYPAL_CREATE_ENDPOINT:'/api/paypal-create-order',PAYPAL_CAPTURE_ENDPOINT:'/api/paypal-capture-order',
  PAYPAL_EMAIL_ENDPOINT:'/api/paypal-paid-order-email',STRIPE_EMAIL_ENDPOINT:'/api/paid-order-email',AIRWALLEX_EMAIL_ENDPOINT:'/api/airwallex-paid-order-email',
  cloneDecorItems:value=>copy(value||{front:[],back:[]}),updateStoredOrder:value=>writes.push(copy(value)),
  calculateOrderPricing:items=>({total:items.reduce((sum,item)=>sum+299+3*((item.decorItems?.front?.length||0)+(item.decorItems?.back?.length||0)),0)}),
  toast:message=>toasts.push(message),showCheckoutReturnNotice:message=>notices.push(message),scrollReturnedCheckout(){},
  applyTagDesign(){},go:screen=>{screens.push(screen);checkout.classList.toggle('active',screen==='checkout');},renderPaymentOrder(){},
  restoreReturnedCheckout:async()=>context.currentOrder,preparePaidOrderScreen(){},syncNfcBreedFromSelection(){},
  startPaymentEmail:()=>counts.receipt++,ensureCheckoutProfiles:()=>true,validateOrderPhoneConfirmations:()=>true,captureTagDesign:()=>order.items[0],
  rememberCheckoutLanguage:value=>{value.language=value.language||'en';},leaveForHostedCheckout:url=>redirects.push(url),
  startAirwallexCheckout:async(_method,openDirect)=>{counts.airwallex++;if(options.directPayments&&openDirect)await openDirect(context.currentOrder);},
  createNfcProfile:async()=>{counts.createdNfc++;nfcCalls.push('create');throw Error('NFC must not be created by a notification retry');},
  orderEmailTasks:new Map(),prepareProductionFiles:async value=>{fileCalls.push(value.id);return options.prepareFiles?options.prepareFiles(value):
   {front:{name:'front.png',blob:'front'},portrait:{name:'portrait.png',blob:'portrait'},back:{name:'back.png',blob:'back'}};},
  blobToDataUrl:async value=>'data:image/png;base64,'+value,notifyOrderStage:async(...args)=>{notifyCalls.push(args);return options.notify?options.notify(...args):{ok:true,queued:true,pending:true};},
  fetch:async(url,init={})=>{const request={url,method:init.method||'GET',body:init.body?JSON.parse(init.body):undefined};requests.push(request);
   const result=await (options.fetch?options.fetch(request):Promise.reject(Error('Unexpected fetch: '+url)));
   return {ok:result.ok!==false,status:result.status||200,json:async()=>result.body||result};},
  history:{replaceState(_state,_title,url){const next=new URL(url,location.origin);location.pathname=next.pathname;location.search=next.search;location.hash=next.hash;}}
 });
 vm.runInContext(recoverySource,context);
 options.beforeChoices?.(context);
 if(options.choices){
  const source=options.walletModule?choicesSource.replaceAll("import('/assets/tsun-express-wallet.mjs?v=3')",'testWalletModule()'):choicesSource;
  if(options.walletModule)context.testWalletModule=async()=>options.walletModule;
  vm.runInContext(source,context);
 }
 const button=text=>elements.find(element=>element.tagName==='BUTTON'&&element.textContent===text);
 const method=id=>elements.find(element=>element.dataset.tsunMethod===id);
 const continueButton=()=>elements.find(element=>element.classList.contains('tsun-method-continue')&&!element.classList.contains('tsun-card-pay'));
 const mailButton=()=>document.getElementById('completionMailStatus')?.children[1];
 return {context,document,requests,writes,notices,toasts,screens,redirects,counts,fileCalls,notifyCalls,button,method,continueButton,mailButton,
  subtitle:()=>elements.find(element=>element.classList.contains('tsun-method-subtitle'))?.textContent,
  async flush(){for(let i=0;i<16;i++)await Promise.resolve();}};
}

test('iOS home and payment help use the same native link and separate web fallbacks',()=>{
 const source=readFileSync(join(__dirname,'../scripts/checkout-whatsapp.js'),'utf8');
 for(const [userAgent,platform,maxTouchPoints,ios] of [
  ['iPhone','iPhone',5,true],['Macintosh','MacIntel',5,true],
  ['Macintosh','MacIntel',0,false],['Android','Linux',5,false]
 ]){
  const web='https://wa.me/85295114233',app='whatsapp://send?phone=85295114233';
  const chat={href:web,target:'_blank',dataset:{appLink:app},removeAttribute(name){delete this[name];}};
  const icon={},events={};
  const home={href:web,contains:node=>node===icon,after(node){this.fallback=node;}};
  const alternative={cloneNode(){return {href:web,hidden:true,setAttribute(k,v){this[k]=v;}};}};
  const links={'#tsunPaymentHelp .ts-payment-help':chat,'#tsunEnterGate .ts-whatsapp-chat':home,
   '#tsunPaymentHelp .ts-payment-web':alternative};
  let click;
  const checkout={addEventListener(type,callback){assert.equal(type,'click');click=callback;}};
  const document={querySelector:selector=>links[selector],getElementById:id=>id==='checkout'?checkout:null,
   addEventListener(type,callback){events[type]=callback;}};
  vm.runInNewContext(source,{navigator:{userAgent,platform,maxTouchPoints},document});
  assert.equal(chat.href,ios?app:web);
  assert.equal(home.href,ios?app:web);
  assert.equal(chat.target,ios?undefined:'_blank');
  if(!ios){assert.equal(click,undefined);assert.equal(home.fallback,undefined);continue;}
  assert.equal(home.fallback.href,web);
  assert.equal(home.fallback.hidden,true);
  events.click({target:icon});
  assert.equal(home.fallback.hidden,false);
  events.click({target:{}});
  assert.equal(home.fallback.hidden,true);
  events.click({target:icon});
  document.hidden=true;
  events.visibilitychange();
  assert.equal(home.fallback.hidden,true);
  // The event may originate from a nested icon in the cloned return notice.
  const fallback={hidden:true};
  click({target:{closest:()=>null}});
  assert.equal(fallback.hidden,true);
  click({target:{closest:()=>({parentElement:{querySelector:()=>fallback}})}});
  assert.equal(fallback.hidden,false);
 }
});

test('checkout help follows an unavailable inline wallet and returns below other payment methods',async()=>{
 const h=browser(draft(),{choices:true});
 const help=h.document.getElementById('tsunPaymentHelp');
 const panel=h.document.getElementById('tsunSpecificPaymentMethods');
 assert.equal(help.parentNode,panel.children[0]);
 // No Stripe SDK exists in this mock. Loading a wallet fails without making a payment.
 h.context.MERCHANT_ORDER_MODE=false;
 for(const method of ['apple','google','card']){
  await h.method(method).click();
  await h.flush();
  assert.equal(help.parentNode,panel.children[0],'method selection alone does not prepare a payment session');
  assert.equal(h.requests.length,0);
  await h.continueButton().click();
  await h.flush();
  assert.ok(help.parentNode.classList.contains('tsun-wallet-area'));
  assert.equal(help.closest('#tsunSpecificPaymentMethods'),panel);
  await h.method('paypal').click();
  assert.equal(help.parentNode,panel.children[0]);
 }
 assert.equal(h.requests.length,0);
 assert.equal(h.redirects.length,0);
});

function shippingWalletBrowser(overrides={},options={}){
 const order=draft(overrides);
 return browser(order,{choices:true,...options,beforeChoices(context){
  const validate=context.validateCustomerEmail;
  context.validateCustomerEmail=()=>{
   if(!validate())return false;
   // The built storefront injects validateShippingBeforePayment here; model its newly persisted binding.
   order.shippingPaymentStarted=true;context.updateStoredOrder(order);return true;
  };
  context.prepareEmailPreviews=async()=>({});
  options.beforeChoices?.(context);
 }});
}

test('a definite Stripe SDK import failure releases only its newly persisted pre-request shipping lock',async()=>{
 const h=shippingWalletBrowser();h.context.MERCHANT_ORDER_MODE=false;
 await h.method('card').click();assert.equal(h.context.currentOrder.shippingPaymentStarted,undefined);
 await h.continueButton().click();await h.flush();
 assert.equal(h.requests.length,0);assert.equal(h.context.currentOrder.shippingPaymentStarted,undefined);
 assert.equal(h.writes.at(-1).shippingPaymentStarted,undefined,'reload also restores an editable address');
 assert.ok(h.writes.some(order=>order.shippingPaymentStarted===true),'the payment action initially persisted the lock');
 assert.equal(h.writes.at(-1).shipAddress,'8 Test Street');
});

test('a missing Stripe SDK or local preview failure before POST also releases the new address lock',async()=>{
 for(const failure of ['missing-sdk','preview']){
  const h=shippingWalletBrowser({}, {walletModule:{preloadWallet(){},walletStripe:async()=>failure==='missing-sdk'?null:{}},
   beforeChoices(context){if(failure==='preview')context.prepareEmailPreviews=async()=>{throw Error('preview unavailable');};}});
  h.context.MERCHANT_ORDER_MODE=false;
  await h.continueButton().click();await h.flush();
  assert.equal(h.requests.length,0);assert.equal(h.context.currentOrder.shippingPaymentStarted,undefined);
  assert.equal(h.writes.at(-1).shippingPaymentStarted,undefined);
 }
});

test('pre-request failure cannot release a pre-existing lock or any existing Stripe or other-provider binding',async()=>{
 for(const overrides of [
  {shippingPaymentStarted:true},
  {stripeSessionId:'cs_existing'},
  {stripeCheckoutPending:true},
  {stripeSessionEmail:'original@example.com'},
  {paypalSessionEmail:'original@example.com'},
  {paypalCheckoutPending:true},
  {airwallexSessionEmail:'original@example.com'},
  {airwallexCheckoutPending:true}
 ]){
  const h=shippingWalletBrowser(overrides);h.context.MERCHANT_ORDER_MODE=false;
  await h.continueButton().click();await h.flush();
  assert.equal(h.requests.length,0);assert.equal(h.context.currentOrder.shippingPaymentStarted,true,JSON.stringify(overrides));
  assert.equal(h.writes.at(-1).shippingPaymentStarted,true);
 }
});

test('a concurrent provider-pending or paid state prevents a local failure from releasing the address',async()=>{
 for(const field of ['airwallexCheckoutPending','paymentStatus']){
  let order;
  const h=shippingWalletBrowser({}, {walletModule:{preloadWallet(){},walletStripe:async()=>{
   order[field]=field==='paymentStatus'?'paid':true;throw Error('SDK failed after state changed');
  }}});
  order=h.context.currentOrder;h.context.MERCHANT_ORDER_MODE=false;
  await h.continueButton().click();await h.flush();
  assert.equal(h.requests.length,0);assert.equal(order.shippingPaymentStarted,true);
  assert.equal(order[field],field==='paymentStatus'?'paid':true);
 }
});

test('leaving or editing the email during pre-request SDK preparation releases only the unstarted lock',async()=>{
 for(const stale of ['email','checkout']){
  let h;
  h=shippingWalletBrowser({}, {walletModule:{preloadWallet(){},walletStripe:async()=>{
   if(stale==='email')h.document.getElementById('customerEmail').value='changed@example.com';
   else h.document.getElementById('checkout').classList.remove('active');
   return {};
  }}});
  h.context.MERCHANT_ORDER_MODE=false;await h.continueButton().click();await h.flush();
  assert.equal(h.requests.length,0);assert.equal(h.context.currentOrder.shippingPaymentStarted,undefined);
  assert.equal(h.writes.at(-1).shippingPaymentStarted,undefined,'the stale pre-request attempt must not lock a reloaded address');
 }
});

test('an ambiguous Stripe create failure retains the same persisted address lock for safe retry',async()=>{
 const h=shippingWalletBrowser({}, {walletModule:{preloadWallet(){},walletStripe:async()=>({})},fetch:async request=>{
  assert.equal(request.url,'/api/create-checkout-session');assert.equal(request.method,'POST');
  throw Error('Network response lost after provider request');
 }});
 h.context.MERCHANT_ORDER_MODE=false;await h.continueButton().click();await h.flush();
 assert.equal(h.requests.length,1);assert.equal(h.context.currentOrder.shippingPaymentStarted,true);
 assert.equal(h.writes.at(-1).shippingPaymentStarted,true);assert.equal(h.requests[0].body.order.shipAddress,'8 Test Street');
});

test('selecting WeChat on iOS and Android discovers H5 before payment without creating an order',async()=>{
 for(const userAgent of ['Mozilla/5.0 (iPhone) Version/18.0 Mobile Safari/604.1','Mozilla/5.0 (Linux; Android 15) Chrome/131.0 Mobile Safari/537.36']){
  const h=browser(draft(),{choices:true,navigator:{userAgent},fetch:async request=>{
   assert.equal(request.url,'/api/airwallex-create-session?channel=fps&paymentMethod=wechatpay');
   assert.equal(request.method,'GET');assert.equal(request.body,undefined);
   return {enabled:true,mobileWebEnabled:true};
  }});
  await h.method('wechat').click();await h.flush();
  assert.match(h.continueButton().textContent,/Continue to .*WeChat/);
  assert.doesNotMatch(h.subtitle(),/not available yet|not enabled|QR code/i);
  assert.equal(h.requests.length,1);assert.equal(h.counts.airwallex,0);
  assert.equal(h.writes.length,0);assert.equal(h.redirects.length,0);
 }
});

test('an unknown H5 capability is neutral and repeated selection shares one pending lookup',async()=>{
 let resolveCapability;
 const h=browser(draft(),{choices:true,navigator:{userAgent:'iPhone Safari'},
  fetch:()=>new Promise(resolve=>{resolveCapability=resolve;})});
 await h.method('wechat').click();await h.flush();
 assert.doesNotMatch(h.subtitle(),/not available yet|not enabled|尚未開通/i);
 await h.method('wechat').click();await h.flush();
 assert.equal(h.requests.length,1);assert.equal(h.counts.airwallex,0);
 resolveCapability({enabled:true,mobileWebEnabled:true});await h.flush();
 assert.match(h.continueButton().textContent,/Continue to .*WeChat/);
});

test('a late WeChat capability response does not change the selected PayPal flow',async()=>{
 let resolveCapability;
 const h=browser(draft(),{choices:true,navigator:{userAgent:'iPhone Safari'},
  fetch:()=>new Promise(resolve=>{resolveCapability=resolve;})});
 await h.method('wechat').click();await h.flush();
 await h.method('paypal').click();
 resolveCapability({enabled:true,mobileWebEnabled:true});await h.flush();
 assert.equal(h.method('paypal').getAttribute('aria-checked'),'true');
 assert.equal(h.method('wechat').getAttribute('aria-checked'),'false');
 assert.doesNotMatch(h.continueButton().textContent,/WeChat/);
 assert.equal(h.counts.airwallex,0);assert.equal(h.redirects.length,0);
});

test('a temporary H5 capability failure can be retried and never claims account approval is missing',async()=>{
 let attempts=0;
 const h=browser(draft(),{choices:true,navigator:{userAgent:'iPhone Safari'},fetch:async request=>{
  assert.equal(request.method,'GET');if(++attempts===1)throw Error('Temporary network failure');
  return {enabled:true,mobileWebEnabled:true};
 }});
 await h.method('wechat').click();await h.flush();
 assert.doesNotMatch(h.subtitle(),/not available yet|not enabled|尚未開通/i);
 assert.equal(h.counts.airwallex,0);
 await h.method('wechat').click();await h.flush();
 assert.equal(attempts,2);assert.match(h.continueButton().textContent,/Continue to .*WeChat/);
});

test('restoring a pending WeChat mobile checkout refreshes capability without creating another payment',async()=>{
 const order=draft({airwallexSessionId:'int_RESTORED_WECHAT',airwallexQrMethod:'wechatpay',airwallexSelectedMethod:'wechat',airwallexWalletRedirect:true});
 const h=browser(order,{choices:true,navigator:{userAgent:'iPhone Safari'},fetch:async request=>{
  assert.equal(request.method,'GET');return {enabled:true,mobileWebEnabled:true};
 }});
 await h.flush();
 assert.equal(h.requests.length,1);assert.equal(h.counts.airwallex,0);
 assert.match(h.continueButton().textContent,/Continue to .*WeChat/);
 assert.equal(order.airwallexSessionId,'int_RESTORED_WECHAT');
});

test('mobile WeChat launch navigates to the unchanged provider URL only after an explicit click',async()=>{
 const redirectUrl='https://wx.tenpay.com/cgi-bin/mmpayweb-bin/checkmweb?prepay_id=synthetic-test';
 const h=browser(draft(),{choices:true,directPayments:true,navigator:{userAgent:'iPhone Safari'},fetch:async request=>{
  if(request.method==='GET')return {enabled:true,mobileWebEnabled:true};
  assert.equal(request.body.mobileOs,'ios');assert.equal(request.body.paymentContext,'browser');
  return {id:'int_H5_MOBILE_TEST',redirectUrl,expiresAt:Date.now()+5*60000};
 }});
 await h.method('wechat').click();await h.flush();
 assert.equal(h.redirects.length,0);assert.equal(h.counts.airwallex,0);
 await h.continueButton().click();await h.flush();
 assert.deepEqual(h.redirects,[redirectUrl]);
 assert.equal(h.requests.filter(request=>request.method==='POST').length,1);
 assert.equal(h.context.currentOrder.paymentStatus,undefined,'redirect is not payment proof');
 assert.equal(h.context.currentOrder.airwallexWalletRedirect,true);
});

test('desktop and known embedded browsers retain WeChat QR while external mobile browsers use H5',async()=>{
 for(const [userAgent,context] of [
  ['desktop mock','browser'],
  ['Mozilla/5.0 (iPhone) MicroMessenger/8.0','wechat'],
  ['Mozilla/5.0 (iPhone) Instagram 360','webview'],
  ['Mozilla/5.0 (Linux; Android 15) [FBAN/FB4A;FBAV/500]','webview'],
  ['Mozilla/5.0 (Linux; Android 15; Pixel 9 Build/AP4A; wv) Chrome/131.0 Mobile Safari/537.36','webview']
 ]){
  const h=browser(draft(),{choices:true,directPayments:true,navigator:{userAgent},fetch:async request=>{
   if(request.method==='GET')return {enabled:true,mobileWebEnabled:true};
   assert.equal(request.body.paymentContext,context);
   return {id:'int_QR_CONTEXT_TEST',qrImage:'data:image/gif;base64,R0lGODlh',expiresAt:Date.now()+2*3600000};
  }});
  await h.method('wechat').click();await h.flush();
  assert.match(h.continueButton().textContent,/QR code/);
  if(context!=='browser')assert.match(h.subtitle(),/Safari.*Chrome/);
  await h.continueButton().click();await h.flush();
  assert.equal(h.requests.filter(request=>request.method==='POST').length,1);
  assert.equal(h.redirects.length,0);assert.equal(h.context.currentOrder.airwallexWalletRedirect,undefined);
 }
});

test('an enabled WeChat account with H5 disabled still offers QR on mobile',async()=>{
 const h=browser(draft(),{choices:true,navigator:{userAgent:'iPhone Safari'},fetch:async()=>({enabled:true,mobileWebEnabled:false})});
 await h.method('wechat').click();await h.flush();
 assert.match(h.continueButton().textContent,/QR code/);
 assert.equal(h.counts.airwallex,0);assert.equal(h.redirects.length,0);
});

test('PayPal cancel return retires the existing order without capturing or creating a replacement',async()=>{
 const order=draft({paypalOrderId:'PAYPAL_OLD',paypalPaymentToken:'capability'});
 const h=browser(order,{search:'?paypal_return=cancelled&order_id='+order.id+'&token=PAYPAL_OLD',fetch:async request=>{
  assert.equal(request.url,'/api/paypal-create-order');assert.equal(request.body.action,'retire');return {retired:true,status:'APPROVED'};
 }});
 await h.context.handlePaypalReturn();
 assert.equal(h.requests.length,1);assert.equal(order.paypalOrderId,undefined);assert.equal(order.previousPaypalOrderId,'PAYPAL_OLD');
 assert.notEqual(order.paymentStatus,'paid');assert.equal(h.counts.receipt,0);
 assert.match(h.notices.at(-1),/checkout is closed/);
});

test('PayPal recover and explicit status only retrieve state, including APPROVED orders',async()=>{
 const order=draft({paypalOrderId:'PAYPAL_STATUS',paypalPaymentToken:'capability'});
 const h=browser(order,{search:'?paypal_recover=1&order_id='+order.id,fetch:async request=>{
  assert.equal(request.url,'/api/paypal-create-order');assert.equal(request.body.action,'status');return {paid:false,status:'APPROVED'};
 }});
 await h.context.handlePaypalReturn();await h.context.checkPaypalPayment(order);
 assert.equal(h.requests.length,2);assert.equal(order.paypalOrderId,'PAYPAL_STATUS');assert.equal(order.paypalLastStatus,'APPROVED');
 assert.notEqual(order.paymentStatus,'paid');assert.ok(h.requests.every(request=>!request.url.includes('capture')));
});

test('an old PayPal checkout upgrades credentials with resumeOnly and still does not capture',async()=>{
 const order=draft({paypalOrderId:'PAYPAL_LEGACY'});
 const h=browser(order,{fetch:async request=>{
  assert.equal(request.url,'/api/paypal-create-order');
  if(request.body.resumeOnly){assert.equal(request.body.action,undefined);return {id:'PAYPAL_LEGACY',paymentToken:'upgraded'};}
  assert.equal(request.body.action,'status');return {paid:false,status:'CREATED'};
 }});
 await h.context.checkPaypalPayment(order);
 assert.equal(order.paypalPaymentToken,'upgraded');assert.equal(h.requests.length,2);
 assert.ok(h.requests.every(request=>!request.url.includes('capture')));
});

test('failed PayPal retirement retains the original IDs and keeps method selection retryable',async()=>{
 const order=draft({paypalOrderId:'PAYPAL_KEEP',paypalPaymentToken:'capability',paypalSessionEmail:'original@example.com'});
 const h=browser(order,{choices:true,fetch:async request=>{
  assert.equal(request.url,'/api/paypal-create-order');assert.equal(request.body.action,'retire');return {ok:false,status:409,body:{error:'Retirement is still pending'}};
 }});
 await h.method('unionpay').fire();
 assert.equal(order.paypalOrderId,'PAYPAL_KEEP');assert.equal(order.paypalPaymentToken,'capability');
 assert.equal(h.counts.airwallex,0);assert.equal(h.method('unionpay').disabled,false);
 assert.equal(h.document.getElementById('tsunMethodWarning').textContent,'Retirement is still pending');
 await h.method('unionpay').fire();assert.equal(h.requests.length,2,'a second explicit retry is available');
});

test('a paid result found while switching PayPal restores success and never starts another payment',async()=>{
 const order=draft({paypalOrderId:'PAYPAL_PAID',paypalPaymentToken:'capability'});
 const h=browser(order,{choices:true,fetch:async request=>{
  assert.equal(request.url,'/api/paypal-create-order');assert.equal(request.body.action,'retire');return {paid:true,orderToken:'paid-proof',captureId:'CAPTURE_1',amountTotal:30200,mode:'live'};
 }});
 await h.method('unionpay').fire();
 assert.equal(order.paymentStatus,'paid');assert.equal(order.paypalOrderId,'PAYPAL_PAID');assert.equal(order.paypalOrderToken,'paid-proof');
 assert.ok(h.screens.includes('orderSuccess'));assert.equal(h.counts.airwallex,0);assert.equal(h.counts.receipt,1);
 await h.continueButton().fire();assert.equal(h.requests.length,1);
 assert.match(h.document.getElementById('tsunMethodWarning').textContent,/already paid/);
});

test('a stale PayPal return token cannot capture the current order',async()=>{
 const order=draft({paypalOrderId:'PAYPAL_CURRENT',paypalPaymentToken:'capability'});
 const h=browser(order,{search:'?paypal_return=success&order_id='+order.id+'&token=PAYPAL_OLD'});
 await h.context.handlePaypalReturn();assert.equal(h.requests.length,0);assert.equal(order.paypalOrderId,'PAYPAL_CURRENT');
 assert.match(h.notices.at(-1),/earlier payment/);
});

test('only the matching successful approval return invokes PayPal capture',async()=>{
 const order=draft({paypalOrderId:'PAYPAL_APPROVED',paypalPaymentToken:'capability'});
 const h=browser(order,{search:'?paypal_return=success&order_id='+order.id+'&token=PAYPAL_APPROVED',fetch:async request=>{
  assert.equal(request.url,'/api/paypal-capture-order');return {paid:true,orderToken:'paid-proof',captureId:'CAPTURE_2',amountTotal:30200};
 }});
 await h.context.handlePaypalReturn();assert.equal(h.requests.length,1);assert.equal(order.paymentStatus,'paid');
});

test('pending Airwallex email and chargeable quantities stay bound for cancellation',async()=>{
 const order=draft({airwallexSessionId:'intent_keep',airwallexQrMethod:'fps'});
 const h=browser(order,{choices:true,fetch:async request=>{
  assert.match(request.url,/airwallex-create-session/);assert.equal(request.body.action,'cancel');
  assert.equal(request.body.order.customerEmail,'original@example.com');assert.equal(request.body.order.items[0].decorItems.front.length,1);
  return {ok:false,status:409,body:{error:'not cancelled'}};
 }});
 h.context.rememberPaymentBinding(order,'airwallex');
 order.items[0].decorItems.front.push({id:'changed-after-start'});
 const input=h.document.getElementById('customerEmail');input.value='new@example.com';h.context.handlePaymentEmailInput(input);
 assert.equal(input.value,'original@example.com');assert.equal(order.customerEmail,'original@example.com');
 await h.button('Change payment email').fire();
 assert.equal(order.airwallexSessionId,'intent_keep');assert.equal(h.context.currentOrder.id,'TS-RECOVERY-OLD');
 assert.equal(input.readOnly,true);assert.equal(h.button('Change payment email').disabled,false);
});

test('email change waits for cancellation, rotates the order, preserves designs and strips payment capabilities',async()=>{
 const order=draft({airwallexSessionId:'intent_cancel',airwallexQrMethod:'fps',airwallexOrderToken:'old-proof',
  stripeSessionId:'cs_old',stripeSessionRetired:true,stripeOrderToken:'old-stripe-proof',paypalOrderToken:'old-paypal-proof',
  paymentTransactionId:'old-transaction',paidAmountCents:30200,completionMailState:'queued'});
 const original=copy(order),h=browser(order,{choices:true,fetch:async request=>{
  assert.equal(request.body.action,'cancel');assert.equal(h.context.currentOrder.id,original.id,'old identity stays until cancellation succeeds');
  return {cancelled:true,attempt:1};
 }});
 h.context.rememberPaymentBinding(order,'airwallex');await h.button('Change payment email').fire();
 const next=h.context.currentOrder;
 assert.notEqual(next.id,original.id);assert.match(next.id,/^TS\d{8}-[A-F0-9]{12}$/);
 assert.equal(order.checkoutSupersededBy,next.id);assert.deepEqual(copy(next.items),original.items);
 assert.equal(next.shipAddress,original.shipAddress);assert.deepEqual(copy(next.nfcProfile),original.nfcProfile);
 assert.equal(next.nfcPreparedBeforePayment,true);assert.equal(next.pricing.total,302);
 for(const key of ['airwallexSessionId','airwallexOrderToken','stripeSessionId','stripeOrderToken','paypalOrderToken',
  'paymentTransactionId','paidAmountCents','completionMailState'])assert.equal(next[key],undefined,key);
 const input=h.document.getElementById('customerEmail');assert.equal(input.readOnly,false);
 input.value='replacement@example.com';h.context.handlePaymentEmailInput(input);assert.equal(next.customerEmail,'replacement@example.com');
});

test('the success modal names the verified provider in the selected interface language',()=>{
 for(const provider of ['Stripe','PayPal','Airwallex'])for(const locale of ['en','zh-Hant']){
  const h=browser(draft({payMethod:provider,paymentStatus:'paid'}),{locale});h.context.openPaymentSuccess();
  const text=h.document.getElementById('paymentSuccessMethod').textContent;
  assert.ok(text.includes(provider));assert.match(text,locale==='en'?/Payment successful/:/付款成功/);
 }
});

function completedOrder(overrides={}){
 return draft({status:'资料已完善',paymentStatus:'paid',payMethod:'Stripe',stripeSessionId:'cs_paid',stripeOrderToken:'paid-proof',
  cloudProfile:{publicUrl:'https://www.8tsun8.com/p/lucky'},completionMailState:'queued',completionMailQueued:true,...overrides});
}

test('retrying an existing completion job sends only action retry and does not recreate NFC or files',async()=>{
 const order=completedOrder(),h=browser(order,{fetch:async request=>{
  assert.equal(request.url,'/api/paid-order-email');assert.equal(request.body.action,'retry');assert.equal(request.body.type,'order_completed');
  assert.equal(request.body.previews,undefined);assert.equal(request.body.attachments,undefined);
  return {queued:true,customerSent:true,merchantSent:true};
 }});
 await h.context.retryCompletionMail(order);
 assert.equal(h.requests.length,1);assert.equal(h.fileCalls.length,0);assert.equal(h.notifyCalls.length,0);assert.equal(h.counts.createdNfc,0);
 assert.equal(order.completionMailState,'sent');assert.equal(h.mailButton().hidden,true);
});

test('completion retry stays available after network failure and does not create a second profile',async()=>{
 let rejectRequest;
 const order=completedOrder(),h=browser(order,{fetch:()=>new Promise((resolve,reject)=>{rejectRequest=reject;})});
 h.context.renderCompletionMailStatus(order);const task=h.context.retryCompletionMail(order);
 assert.equal(h.mailButton().disabled,true);rejectRequest(Error('synthetic network failure'));await task;
 assert.equal(h.mailButton().disabled,false);assert.equal(h.mailButton().hidden,false);
 assert.equal(order.completionMailQueued,true);assert.equal(h.fileCalls.length,0);assert.equal(h.counts.createdNfc,0);
});

test('an existing backend completion job is retried even when the initial response or local queued flag was lost',async()=>{
 const order=completedOrder({completionMailQueued:false,completionMailState:'retry'}),h=browser(order,{fetch:async request=>{
  assert.equal(request.body.action,'retry');return {queued:true,pending:true,customerSent:false,merchantSent:false};
 },prepareFiles:async()=>{throw Error('another browser has no production files');}});
 await h.context.retryCompletionMail(order);
 assert.equal(h.requests.length,1,'query/retry the durable job before assuming files must be recreated');
 assert.equal(h.fileCalls.length,0);assert.equal(h.notifyCalls.length,0);assert.equal(h.counts.createdNfc,0);
 assert.equal(order.completionMailQueued,true);assert.equal(h.mailButton().disabled,false);
});

test('an HTTP retry failure retains knowledge of the queued completion job',async()=>{
 const order=completedOrder(),h=browser(order,{fetch:async()=>({ok:false,status:503,body:{error:'temporary service failure'}})});
 await h.context.retryCompletionMail(order);
 assert.equal(order.completionMailQueued,true);assert.equal(h.fileCalls.length,0);
 assert.equal(h.mailButton().disabled,false);assert.equal(h.mailButton().hidden,false);
});

function paypalDispatcher(service){
 const module={exports:{}};
 vm.runInNewContext(readFileSync(join(__dirname,'../api/paypal-create-order.js'),'utf8'),{
  module,exports:module.exports,require:name=>{assert.equal(name,'../server/paypal-orders');return service;}});
 return module.exports;
}
function apiResponse(){return {statusCode:200,status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;}};}

test('the shared PayPal endpoint dispatches status and retirement with original credentials and never captures',async()=>{
 for(const action of ['status','retire']){
  const calls=[],body={action,orderId:'TS-DISPATCH',paypalOrderId:'PAYPAL123456',paymentToken:'attempt-token',checkoutToken:'return-token'};
  const handler=paypalDispatcher({post:()=>true,bodyOf:req=>req.body,
   status:async(...args)=>{calls.push({action:'status',args});return {status:'APPROVED',paid:false};},
   retire:async(...args)=>{calls.push({action:'retire',args});return {status:'RETIRED',retired:true};},
   create(){throw Error('status/retire must not create a replacement');},capture(){throw Error('status/retire must not capture');},
   error:(res,error)=>res.status(error.status||500).json({error:error.message})});
  const res=apiResponse();await handler({method:'POST',body},res);
  assert.equal(res.statusCode,200);assert.equal(calls.length,1);assert.equal(calls[0].action,action);
  assert.equal(calls[0].args[0],body.orderId);assert.equal(calls[0].args[1],body.paypalOrderId);assert.equal(calls[0].args[2],body);
 }
});

test('the shared PayPal endpoint preserves create/resumeOnly and rejects unknown actions before creating',async()=>{
 const creates=[];
 const handler=paypalDispatcher({post:()=>true,bodyOf:req=>req.body,
  create:async(req,order,locale,options)=>{creates.push({order,locale,resumeOnly:options.resumeOnly});return {id:'PAYPAL_CREATED'};},
  status(){throw Error('unexpected status');},retire(){throw Error('unexpected retirement');},
  error:(res,error)=>res.status(error.status||500).json({error:error.message})});
 for(const body of [{order:draft(),locale:'en-HK'},{order:draft(),locale:'zh-HK',resumeOnly:true},{action:'create',order:draft()}]){
  const res=apiResponse();await handler({method:'POST',body},res);assert.equal(res.statusCode,200);
  assert.equal(creates.at(-1).order,body.order);assert.equal(creates.at(-1).resumeOnly,body.resumeOnly===true);
 }
 for(const action of ['capture','constructor','unexpected']){
  const res=apiResponse();await handler({method:'POST',body:{action,order:draft()}},res);assert.equal(res.statusCode,422);
 }
 assert.equal(creates.length,3);
});

test('shared PayPal routing preserves method and payment authorization failures without create fallback',async()=>{
 const calls=[];
 const handler=paypalDispatcher({post:(req,res)=>{if(req.method==='POST')return true;res.status(405).json({error:'POST required'});return false;},
  bodyOf:req=>req.body,status:async()=>{calls.push('status');throw Object.assign(Error('invalid payment capability'),{status:401});},
  create(){throw Error('no create fallback');},error:(res,error)=>res.status(error.status||500).json({error:error.message})});
 const get=apiResponse();await handler({method:'GET'},get);assert.equal(get.statusCode,405);assert.equal(calls.length,0);
 const post=apiResponse();await handler({method:'POST',body:{action:'status',orderId:'TS-DISPATCH',paypalOrderId:'PAYPAL123456'}},post);
 assert.equal(post.statusCode,401);assert.deepEqual(calls,['status']);
});

test('Vercel packaging remains within twelve API entrypoints and has no removed function configuration',()=>{
 const {readdirSync,existsSync}=require('node:fs'),root=join(__dirname,'..');
 const files=readdirSync(join(root,'api')).filter(name=>/\.(?:js|mjs|ts)$/.test(name));
 assert.ok(files.length<=12,'Hobby permits at most 12 deployed functions');
 const config=JSON.parse(readFileSync(join(root,'vercel.json'),'utf8'));
 for(const name of Object.keys(config.functions))assert.ok(existsSync(join(root,name)),name);
 for(const removed of ['order-notifications.js','paypal-order-status.js','paypal-retire-order.js']){
  assert.ok(!files.includes(removed));assert.equal(config.functions['api/'+removed],undefined);
 }
 assert.equal(config.crons.length,2,'reuse existing provider cron schedules');
});

function signedReturnBrowser(local,recovered,{ok=true}={}){
 const requests=[],writes=[],window=new EventTarget(),document=new EventTarget();
 document.getElementById=()=>({value:''});window.scrollTo=()=>{};
 const context=vm.createContext({window,document,URLSearchParams,AbortSignal:{timeout:()=>({})},
  location:{search:'?checkout_token=signed-return-capability'},state:{},go(){},
  loadOrders:()=>local?[local]:[],updateStoredOrder:order=>writes.push(copy(order)),
  fetch:async(url,options)=>{requests.push({url,body:JSON.parse(options.body)});return {ok,json:async()=>({order:recovered})};}});
 vm.runInContext(readFileSync(join(__dirname,'../assets/tsun-checkout-return.js'),'utf8'),context);
 context.showCheckoutReturnNotice=()=>{};context.scrollReturnedCheckout=()=>{};
 return {context,requests,writes};
}

test('signed PayPal return restores only the cancelled Stripe identity while keeping local design and photos',async()=>{
 const local=draft({items:[{petName:'Lucky',photoData:'data:image/png;base64,local-photo'}]});
 const savedItems=local.items;
 const recovered={...draft(),stripeSessionId:'cs_live_retired_123',stripeSessionEmail:local.customerEmail,
  stripeSessionRetired:true,stripeCheckoutPending:false};
 const h=signedReturnBrowser(local,recovered);
 const order=await h.context.restoreReturnedCheckout(local.id,'paypal');
 assert.equal(order,local);assert.equal(order.items,savedItems);assert.equal(order.items[0].photoData,'data:image/png;base64,local-photo');
 assert.equal(order.stripeSessionId,'cs_live_retired_123');assert.equal(order.stripeSessionRetired,true);assert.equal(order.stripeCheckoutPending,false);
 assert.equal(h.requests.length,1,'local checkout still consults the signed recovery endpoint');
 assert.equal(h.requests[0].body.provider,'paypal');assert.equal(h.requests[0].body.token,'signed-return-capability');
});

test('signed return never replaces active or paid Stripe identity or merges mismatched recovery data',async()=>{
 for(const [localPatch,remotePatch] of [
  [{stripeSessionId:'cs_live_active',stripeSessionRetired:false},{}],
  [{paymentStatus:'paid'},{}],[{}, {customerEmail:'another@example.com'}],
  [{}, {stripeSessionRetired:false}],[{}, {checkoutServerPaid:true}],[{}, {stripeSessionId:'invalid'}]
 ]){
  const local=draft(localPatch),before=copy(local);
  const recovered={...draft(),stripeSessionId:'cs_live_retired',stripeSessionEmail:local.customerEmail,stripeSessionRetired:true,...remotePatch};
  const h=signedReturnBrowser(local,recovered);await h.context.restoreReturnedCheckout(local.id,'paypal');
  assert.deepEqual(local,before);
 }
 const local=draft(),h=signedReturnBrowser(local,{...draft(),stripeSessionId:'cs_live_retired',stripeSessionRetired:true},{ok:false});
 assert.equal(await h.context.restoreReturnedCheckout(local.id,'paypal'),local);
 assert.equal(local.stripeSessionId,undefined,'failed recovery cannot manufacture a cancelled identity');
});
