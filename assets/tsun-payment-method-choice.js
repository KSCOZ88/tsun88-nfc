'use strict';
/* 8TSUN8 checkout. Payment marks are served locally. */
(function(){
 const choices=[
  {id:'card',en:'Credit / Debit Card',zh:'信用卡／扣賬卡',subEn:'Enter your card securely here',subZh:'在此安全輸入銀行卡資料',logos:['visa','mastercard','americanexpress']},
  {id:'apple',en:'Apple Pay',zh:'Apple Pay',subEn:'Confirm with Apple Pay on a supported device',subZh:'於支援的裝置使用 Apple Pay 確認',logos:['applepay']},
  {id:'google',en:'Google Pay',zh:'Google Pay',subEn:'Confirm with Google Pay on a supported device',subZh:'於支援的裝置使用 Google Pay 確認',logos:['googlepay']},
  {id:'paypal',en:'PayPal',zh:'PayPal',subEn:'Secure PayPal checkout',subZh:'使用 PayPal 安全付款',logos:['paypal'],provider:'paypal'},
  {id:'alipayhk',en:'AlipayHK',zh:'AlipayHK 支付寶香港',subEn:'Hong Kong wallet · Airwallex',subZh:'香港錢包 · Airwallex',logos:['alipayhk'],provider:'airwallex',qr:'alipayhk'},
  {id:'fps',en:'FPS',zh:'FPS 轉數快',subEn:'Hong Kong bank app · Airwallex',subZh:'香港銀行 App · Airwallex',logos:['fps'],provider:'airwallex',qr:'fps'},
  {id:'unionpay',en:'UnionPay',zh:'銀聯 UnionPay',subEn:'UnionPay card · Airwallex',subZh:'銀聯卡 · Airwallex',logos:['unionpay'],provider:'airwallex'},
  {id:'alipay',en:'Alipay',zh:'支付寶（內地版）',subEn:'Mainland wallet · Airwallex',subZh:'內地錢包 · Airwallex',logos:['alipay'],provider:'airwallex',qr:'alipaycn'},
  {id:'wechat',en:'WeChat Pay',zh:'微信支付 WeChat Pay',subEn:'Mainland and Hong Kong wallets · Airwallex',subZh:'內地及香港錢包 · Airwallex',logos:['wechatpay'],provider:'airwallex',qr:'wechatpay'},
 ];
 function zh(){return String(window.TsunI18n?.locale||document.documentElement.lang||'en').toLowerCase().startsWith('zh');}
 function msg(a,b){return zh()?a:b;}
 function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;}
 function preview(){return location.hostname.endsWith('.vercel.app');}
 function mobileOS(){
  const agent=navigator.userAgent;
  if(/Android/i.test(agent))return 'android';
  if(/iPhone|iPad|iPod/i.test(agent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1))return 'ios';
  return '';
 }
 function inWeChat(){return /MicroMessenger/i.test(navigator.userAgent);}
 function browserPaymentContext(){
  if(inWeChat())return 'wechat';
  const agent=navigator.userAgent;
  return /\b(?:FBAN|FBAV|FB_IAB|IAB|Instagram)\b/i.test(agent)||(/Android/i.test(agent)&&/;\s*wv\b/i.test(agent))
   ?'webview':'browser';
 }
 function checkoutOrder(){return typeof currentOrder==='undefined'?null:currentOrder;}
 function directMethod(order){return order?.airwallexQrMethod||(order?.airwallexFpsStarted?'fps':null);}
 function pendingAirwallex(order){return Boolean((order?.airwallexSessionId||order?.airwallexSessionKind||directMethod(order))&&order.paymentStatus!=='paid');}
 function matchesActiveMethod(order,choice){
  const qr=directMethod(order);
  return qr?choice.qr===qr:order?.airwallexSessionKind==='unionpay'&&!order.airwallexSessionExpired&&choice.id==='unionpay';
 }
 function init(){
  if(document.getElementById('tsunSpecificPaymentMethods'))return;
  const paypal=document.getElementById('paypalPaymentPanel');
  const stripe=document.getElementById('stripePaymentPanel');
  const paypalBtn=document.getElementById('paypalPayBtn');
  const stripeBtn=document.getElementById('stripePayBtn');
  if(!paypal||!stripe||!paypalBtn||!stripeBtn)return;
  paypal.hidden=true;stripe.hidden=true;paypal.style.display='none';stripe.style.display='none';
  const airwallex=document.getElementById('airwallexPaymentPanel');
  const airwallexBtn=document.getElementById('airwallexPayBtn');
  const recover=document.getElementById('airwallexRecoverBtn');
  const airwallexTest=typeof AIRWALLEX_TEST_CHECKOUT!=='undefined'&&AIRWALLEX_TEST_CHECKOUT;
  const fpsTest=typeof AIRWALLEX_FPS_MERCHANT_TEST!=='undefined'&&AIRWALLEX_FPS_MERCHANT_TEST;
  if(airwallex){airwallex.hidden=true;airwallex.style.display='none';}
  const available=choices.filter(choice=>choice.provider!=='airwallex'||(airwallexBtn&&recover));
  if(!document.getElementById('tsunSpecificPaymentMethodsStyle')){
   const link=el('link');link.id='tsunSpecificPaymentMethodsStyle';link.rel='stylesheet';link.href='/assets/tsun-payment-method-choice.css?v=5';document.head.append(link);
  }
  const panel=el('div','payment-panel');panel.id='tsunSpecificPaymentMethods';panel.setAttribute('role','group');panel.setAttribute('aria-label','Payment methods');
  const wrap=el('div','payment-code-box');panel.append(wrap);
  const heading=el('h3','tsun-method-title');const subtitle=el('p','tsun-method-subtitle');
  const buttons=el('div');buttons.id='tsunMethodButtons';buttons.setAttribute('role','radiogroup');
  const warning=el('small');warning.id='tsunMethodWarning';warning.setAttribute('role','status');warning.setAttribute('aria-live','polite');
  const deliveryHint=el('div','tsun-delivery-hint');
  deliveryHint.setAttribute('role','status');
  deliveryHint.style.cssText='color:#78430b;font-size:15px;line-height:1.5;text-align:center;margin:12px 0 6px;font-weight:600';
  function needsDelivery(order){
   return Boolean(order&&order.paymentStatus!=='paid'&&!preview()&&typeof isCheckoutShippingReady==='function'&&!isCheckoutShippingReady(order));
  }
  function refreshDeliveryHint(){
   const pendingDelivery=needsDelivery(checkoutOrder());
   deliveryHint.hidden=!pendingDelivery;
   deliveryHint.textContent=pendingDelivery?msg('請填妥配送資料。按付款按鈕時，需要修改的欄位會標紅並說明原因。',
    'Complete your delivery details. Your payment button will highlight any missing or incorrect fields.') : '';
  }
  function showDelivery(){
   if(typeof reviewCheckoutShipping==='function'){
    reviewCheckoutShipping();
    return;
   }
   const section=document.getElementById('checkoutShipment');
   if(!section||section.hidden)return;
   section.tabIndex=-1;
   section.focus({preventScroll:true});
   section.style.scrollMarginTop='105px';
   section.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  const continueButton=el('button','tsun-method-continue');continueButton.type='button';
  const foot=el('div','tsun-method-footnote');
  const paymentHelp=document.getElementById('tsunPaymentHelp');
  const checkStripe=el('button','secondary tsun-method-recover');checkStripe.type='button';checkStripe.hidden=true;
  const checkPaypal=el('button','secondary tsun-method-recover');checkPaypal.type='button';checkPaypal.hidden=true;
  const editEmail=el('button','secondary tsun-method-recover');editEmail.type='button';editEmail.hidden=true;
  const qrBox=el('section','tsun-fps-qr');
  qrBox.hidden=true;
  const qrImage=el('img');
  const qrInstructions=el('p');
  const qrStatus=el('p');qrStatus.setAttribute('role','status');
  const saveQr=el('button','secondary tsun-save-payment-code');
  saveQr.type='button';
  saveQr.hidden=true;
  qrBox.append(qrInstructions,qrImage,saveQr,qrStatus);
  const saveDialog=el('dialog');saveDialog.id='tsunPaymentImageDialog';
  saveDialog.setAttribute('aria-labelledby','tsunPaymentImageTitle');
  saveDialog.setAttribute('aria-describedby','tsunPaymentImageHelp');
  const saveTitle=el('h3');saveTitle.id='tsunPaymentImageTitle';
  const saveHelp=el('p');saveHelp.id='tsunPaymentImageHelp';
  const saveImage=el('img');
  const closeSave=el('button','secondary');closeSave.type='button';
  saveDialog.append(saveTitle,saveHelp,saveImage,closeSave);
  document.body.append(saveDialog);
  closeSave.addEventListener('click',closeSaveDialog);
  const changeMethod=el('button','secondary tsun-method-recover');
  changeMethod.type='button';
  changeMethod.addEventListener('click',()=>switchPayment('card'));
  wrap.append(heading,subtitle,buttons,warning,deliveryHint,continueButton,foot);
  wrap.insertBefore(qrBox,continueButton);
  wrap.insertBefore(changeMethod,foot);
  wrap.insertBefore(checkStripe,foot);
  wrap.insertBefore(checkPaypal,foot);
  wrap.insertBefore(editEmail,foot);
  paypal.parentNode.insertBefore(panel,paypal);
  if(recover){
   recover.classList.add('tsun-method-recover');
   wrap.insertBefore(recover,foot);
  }
  const initialOrder=checkoutOrder();
  const previousChoice=initialOrder?.airwallexSelectedMethod;
  let selected=(previousChoice==='wechat-hk'?'wechat':previousChoice)||(fpsTest?'fps':airwallexTest?'alipayhk':'card');
  let openingPayment=false;
  const qrAvailability=new Map();
  let qrTimer;
  let qrOrder;
  let qrExpires=0;
  let checkingSession;
  let qrPhoto;
  let qrPhotoSource='';
  let sharingPhoto=false;
  const os=mobileOS();
  const paymentContext=browserPaymentContext();
  const embeddedBrowser=paymentContext!=='browser';
  let wechatH5;
  let wechatCapabilityState='unknown';
  let wechatCapabilityRequest;
  const qrEndpoint=method=>'/api/airwallex-create-session?channel=fps&paymentMethod='+encodeURIComponent(method);
  function loadWechatCapability(){
   if(wechatCapabilityRequest)return wechatCapabilityRequest;
   if(wechatCapabilityState==='ready')return Promise.resolve(true);
   wechatCapabilityState='loading';
   // Selection only reads configuration. Share this request with Continue and
   // keep a failed lookup distinct from an explicitly disabled capability.
   wechatCapabilityRequest=Promise.resolve().then(async()=>{
    try{
     const response=await fetch(qrEndpoint('wechatpay'),{cache:'no-store',signal:AbortSignal.timeout(10000)});
     const result=await response.json();
     if(!response.ok||typeof result.enabled!=='boolean'||typeof result.mobileWebEnabled!=='boolean')throw Error();
     qrAvailability.set('wechatpay',result.enabled);
     wechatH5=result.mobileWebEnabled;
     wechatCapabilityState='ready';
     return true;
    }catch{
     wechatCapabilityState='error';
     return false;
    }
   }).finally(()=>{wechatCapabilityRequest=undefined;refresh();});
   return wechatCapabilityRequest;
  }
  function closeSaveDialog(){
   if(saveDialog.open)saveDialog.close();
   saveImage.removeAttribute('src');
  }
  function clearQrPhoto(){
   qrPhoto=undefined;qrPhotoSource='';
   closeSaveDialog();
  }
  function prepareQrPhoto(source){
   clearQrPhoto();
   if(!os||typeof source!=='string'||!source.startsWith('data:image/png;base64,'))return;
   qrPhotoSource=source;
   // Prepare the file before the tap. Awaiting a fetch during the tap can lose
   // the transient user activation required by iOS's native share sheet.
   try{
    const bytes=Uint8Array.from(atob(source.slice(source.indexOf(',')+1)),c=>c.charCodeAt(0));
    qrPhoto=new File([bytes],'8TSUN8-payment-code.png',{type:'image/png'});
   }catch{ /* The real image remains available for native long-press saving. */ }
  }
  function currentQrPhoto(){
   return Boolean(qrPhotoSource&&qrOrder===checkoutOrder()&&pendingAirwallex(qrOrder)
    &&directMethod(qrOrder)&&!qrOrder.airwallexWalletRedirect&&Date.now()<qrExpires);
  }
  function openSaveImage(){
   if(!currentQrPhoto())return;
   if(typeof saveDialog.showModal!=='function'){
    // Older browsers can still save the visible image with their native menu.
    qrImage.scrollIntoView({block:'center',behavior:'smooth'});
    return;
   }
   saveImage.src=qrPhotoSource;
   if(!saveDialog.open)saveDialog.showModal();
  }
  saveQr.addEventListener('click',async()=>{
   if(sharingPhoto)return;
   if(!currentQrPhoto()){clearQrPhoto();refresh();return;}
   const source=qrPhotoSource;
   try{
    if(!qrPhoto||typeof navigator.share!=='function'||typeof navigator.canShare!=='function'
      ||!navigator.canShare({files:[qrPhoto]})){
     openSaveImage();return;
    }
    sharingPhoto=true;saveQr.disabled=true;
    // Share only an image, not a URL or a download. The OS chooses the available
    // actions; a resolved share promise does not prove a photo was saved.
    await navigator.share({files:[qrPhoto]});
   }catch(error){
    if(error?.name!=='AbortError'&&source===qrPhotoSource)openSaveImage();
   }finally{
    sharingPhoto=false;refresh();
   }
  });
  const walletArea=el('div','tsun-wallet-area');
  const walletStatus=el('div','tsun-wallet-status');
  walletStatus.setAttribute('role','status');
  const walletTotal=el('p','tsun-wallet-total');walletTotal.hidden=true;
  const walletHost=el('div');
  walletArea.append(walletStatus,walletTotal,walletHost);
  const cardPay=el('button','tsun-method-continue tsun-card-pay');cardPay.type='button';cardPay.hidden=true;
  walletArea.append(cardPay);
  const emailInput=document.getElementById('customerEmail');
  let wallet=null,preparingWallet=false,warmedWallet=false;
  const isWallet=id=>id==='apple'||id==='google';
  const isInlineStripe=id=>id==='card'||isWallet(id);
  let confirmationLocked=false,previousEmailReadOnly=false;
  const navigationLocks=new Map();
  function lockConfirmation(locked){
   if(confirmationLocked===locked)return;
   confirmationLocked=locked;
   if(locked){
    if(emailInput){previousEmailReadOnly=emailInput.readOnly;emailInput.readOnly=true;}
    // Keep the Stripe iframe interactive for card authentication, while
    // preventing changes to the order that the customer is authorising.
    document.querySelectorAll('[data-go],[data-set-language]').forEach(control=>{
     if('disabled' in control){navigationLocks.set(control,control.disabled);control.disabled=true;}
    });
   }else{
    if(emailInput)emailInput.readOnly=previousEmailReadOnly;
    navigationLocks.forEach((disabled,control)=>{control.disabled=disabled;});navigationLocks.clear();
   }
  }
  document.addEventListener('click',event=>{
   if(!confirmationLocked)return;
   const target=event.target.closest?.('[data-go],[data-set-language],header .brand,header a');
   if(target){event.preventDefault();event.stopImmediatePropagation();}
  },true);
  function stripeReturnUrl(order){
   try{
    const url=new URL(order?.stripeReturnUrl||'',location.origin);
    return url.origin===location.origin&&url.searchParams.get('order_id')===order.id&&
     url.searchParams.get('session_id')===order.stripeSessionId&&url.searchParams.get('stripe_return')==='success'
     ?url.href:null;
   }catch{return null;}
  }
  checkStripe.addEventListener('click',()=>{
   const url=stripeReturnUrl(checkoutOrder());
   if(url&&!openingPayment&&!preparingWallet)location.assign(url);
  });
  checkPaypal.addEventListener('click',async()=>{
   const order=checkoutOrder();if(openingPayment||preparingWallet||!order?.paypalOrderId)return;
   openingPayment=true;refresh();
   try{
    const result=await checkPaypalPayment(order);
    if(result.paid)return;
    if(result.status==='APPROVED')selected='paypal';
    warning.textContent=result.status==='APPROVED'
     ?msg('PayPal 已批准付款。請點「完成 PayPal 付款」繼續。','PayPal approved this payment. Choose Complete PayPal payment to finish.')
     :msg('PayPal 尚未確認收款。可繼續 PayPal 或更換付款方式。','PayPal has not confirmed payment. Continue with PayPal or change payment method.');
   }catch(error){warning.textContent=error.message;}
   finally{openingPayment=false;refresh();}
  });
  async function switchPaypal(next){
   const order=checkoutOrder();if(!order?.paypalOrderId||openingPayment||preparingWallet)return false;
   openingPayment=true;warning.textContent=msg('正在核對原 PayPal 付款…','Checking the previous PayPal payment…');refresh();
   try{
    const result=await checkPaypalPayment(order,{retire:true});
    if(order!==checkoutOrder()||result.paid)return false;
    if(!result.retired)throw new Error(msg('請先核對原 PayPal 付款，再更換付款方式。','Check the earlier PayPal payment before changing methods.'));
    selected=next;warning.textContent='';return true;
   }catch(error){warning.textContent=error.message;return false;}
   finally{openingPayment=false;refresh();}
  }
  async function retireStripe(order){
   if(!order.stripeSessionId||order.stripeSessionRetired)return true;
   const response=await fetch('/api/create-checkout-session',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'retireStripeSession',order,sessionId:order.stripeSessionId}),signal:AbortSignal.timeout(45000)});
   const result=await response.json().catch(()=>({}));
   if(!response.ok||!result.retired)throw new Error(msg('原付款尚未確認取消，請先查詢付款狀態。','The earlier payment is not confirmed as cancelled. Check its status first.'));
   order.stripeSessionRetired=true;order.stripeCheckoutPending=false;updateStoredOrder(order);return true;
  }
  editEmail.addEventListener('click',async()=>{
   const order=checkoutOrder();if(!order||openingPayment||preparingWallet||confirmationLocked||order.paymentStatus==='paid')return;
   if(pendingAirwallex(order)&&!await switchPayment(selected))return;
   if(order.paypalOrderId&&!await switchPaypal(selected))return;
   if(order.paypalSessionEmail&&!order.paypalOrderId&&!order.previousPaypalOrderId){
    warning.textContent=msg('請先重試原 PayPal 付款，核對狀態後再修改電郵。','Retry the original PayPal checkout to confirm its status before changing email.');return;
   }
   openingPayment=true;refresh();
   try{
    await retireStripe(order);
    if(order!==checkoutOrder()||order.paymentStatus==='paid')return;
    discardWallet();clearTimeout(qrTimer);clearQrPhoto();qrOrder=null;
    const next=renewCheckoutForEmail(order);
    if(emailInput){emailInput.readOnly=false;emailInput.value=next.customerEmail;emailInput.focus();emailInput.select();}
    warning.textContent=msg('原付款已關閉，設計及資料已保留。請修改電郵後繼續付款。','The previous payment is closed. Your design and details are saved. Update your email to continue.');
   }catch(error){warning.textContent=error.message;}
   finally{openingPayment=false;refresh();}
  });
  function discardWallet(){
   if(!wallet)return;
   const previous=wallet;wallet=null;
   previous.destroy?.();
   walletHost.replaceChildren();walletArea.remove();walletStatus.textContent='';walletTotal.textContent='';cardPay.hidden=true;
  }
  function walletCurrent(entry){
   return wallet===entry&&checkoutOrder()===entry.order&&entry.email===emailInput?.value.trim()&&
    entry.order.paymentStatus!=='paid'&&selected===entry.id&&entry.lang===zh()&&panel.closest('#checkout')?.classList.contains('active');
  }
  async function prepareWallet(choice){
   const order=checkoutOrder();
   if(!isInlineStripe(choice?.id)||openingPayment||preparingWallet||preview()||!order||MERCHANT_ORDER_MODE||
      LOCAL_FILE_REVIEW||PROFILE_PREVIEW_MODE||pendingAirwallex(order)||order.paymentStatus==='paid')return;
   if(order.paypalOrderId){warning.textContent=msg('請先核對原有 PayPal 付款。','Check your previous PayPal payment first.');return;}
   const hasProviderState=()=>Boolean(order.paymentStatus==='paid'||order.paidAt||order.paymentTransactionId||
    Object.keys(order).some(key=>/^(stripe|paypal|airwallex)/.test(key)&&Boolean(order[key])));
   const mayIntroduceShippingLock=!order.shippingPaymentStarted&&!hasProviderState();
   if(!ensureCheckoutProfiles()||!validateOrderPhoneConfirmations(order.items||[captureTagDesign()])||!validateCustomerEmail())return;
   const introducedShippingLock=mayIntroduceShippingLock&&order.shippingPaymentStarted===true;
   let providerCreateStarted=false;
   discardWallet();
   const entry={id:choice.id,order,email:order.customerEmail,lang:zh(),phase:'loading'};
   wallet=entry;preparingWallet=entry;refresh();
   function releaseUnstartedShippingLock(){
    // A definite local SDK/preparation failure can release only this attempt's new lock.
    // Once a create request begins, its result can be uncertain and the original address must stay bound.
    if(!introducedShippingLock||providerCreateStarted||order.shippingPaymentStarted!==true||hasProviderState())return;
    const editable={...order};delete editable.shippingPaymentStarted;
    try{updateStoredOrder(editable);}catch{return;}
    delete order.shippingPaymentStarted;
    if(order===checkoutOrder())renderPaymentOrder(order);
   }
   function unavailable(phase='error'){
    releaseUnstartedShippingLock();
    if(!walletCurrent(entry))return;
    entry.phase=phase;entry.destroy?.();entry.destroy=null;
    walletHost.replaceChildren();refresh();
   }
   try{
    const {walletStripe,mountWallet,mountCard}=await import('/assets/tsun-express-wallet.mjs?v=3');
    const stripe=await walletStripe(entry.lang?'zh-HK':'en');
    if(!walletCurrent(entry))return;
    if(!stripe){unavailable();return;}
    rememberCheckoutLanguage(order);order.payMethod='Stripe';order.status='等待付款';
    order.pricing=calculateOrderPricing(order.items||[]);updateStoredOrder(order);
    const previews=await prepareEmailPreviews(order);
    if(!walletCurrent(entry))return;
    const stripeMethod=choice.id==='card'?'inline_card':'express_card';
    providerCreateStarted=true;
    const response=await fetch('/api/create-checkout-session',{method:'POST',headers:{'Content-Type':'application/json'},
     body:JSON.stringify({order,previews,locale:entry.lang?'zh-HK':'en',paymentMethod:stripeMethod,
      switchPaymentMethod:Boolean(order.stripeSessionId)})});
    const session=await response.json();
    if(!response.ok||!session.id||!session.clientSecret)throw new Error('Wallet session unavailable');
    // Remember the session even when the shopper left the page while it was being created.
    order.stripeSessionId=session.id;order.stripeSelectedMethod=stripeMethod;order.stripeSessionEmail=entry.email;
    order.stripeReturnUrl=session.returnUrl;
    order.stripeSessionRetired=false;order.stripeCheckoutPending=true;updateStoredOrder(order);
    if(!walletCurrent(entry))return;
    history.replaceState({},document.title,location.pathname+'?checkout_resume='+encodeURIComponent(order.id));
    const method=choice.id==='card'?'card':choice.id==='apple'?'applePay':'googlePay';
    if(session.walletDomain?.[method]==='inactive'){unavailable();return;}
    const callbacks={
     current:()=>walletCurrent(entry)&&order.stripeSessionId===session.id&&!order.stripeSessionRetired&&!pendingAirwallex(order)&&
      (typeof isCheckoutShippingReady!=='function'||isCheckoutShippingReady(order)),
     total(amount){if(walletCurrent(entry)){entry.total=amount;refresh();}},
     ready(){if(walletCurrent(entry)){entry.phase='ready';refresh();}},
     unavailable,
     busy(value){openingPayment=value;if(value)entry.message='';lockConfirmation(value);refresh();},
     error(message){entry.message=message||msg('付款未完成，可再試一次。','Payment was not completed. Please try again.');refresh();},
     cancel(){entry.message=msg('已關閉付款視窗，尚未確認付款。你可以重試或更換付款方式。','Payment window closed. You can retry or choose another payment method.');refresh();},
     verify(url){location.assign(url);}
    };
    entry.destroy=method==='card'?mountCard(stripe,session,walletHost,callbacks):mountWallet(stripe,session,method,walletHost,callbacks);
    entry.confirm=entry.destroy.confirm;
   }catch{unavailable();}
   finally{releaseUnstartedShippingLock();if(preparingWallet===entry)preparingWallet=false;refresh();}
  }
  cardPay.addEventListener('click',()=>{
   if(wallet?.id==='card'&&wallet.phase==='ready'&&!openingPayment&&!preparingWallet){
    if(typeof validateShippingBeforePayment==='function'&&!validateShippingBeforePayment(checkoutOrder()))return;
    void wallet.confirm?.();
   }
  });
  emailInput?.addEventListener('input',()=>{if(wallet&&!walletCurrent(wallet)){discardWallet();refresh();}});
  const nodes=[];
  for(const choice of available){
   const b=el('button','tsun-method-option');b.type='button';b.dataset.tsunMethod=choice.id;b.setAttribute('role','radio');
   const indicator=el('span','tsun-method-indicator');indicator.setAttribute('aria-hidden','true');
   const copy=el('span','tsun-method-copy');const name=el('span','tsun-method-name');const detail=el('span','tsun-method-detail');
   const marks=el('span','tsun-method-logos');
   choice.logos.forEach(id=>{const logo=el('img','tsun-method-logo'+(choice.logos.length===1?' tsun-single-logo':''));logo.src='/assets/payment-logos/'+id+'.svg';logo.alt=id==='wechatpay'?'WeChat Pay':id;logo.loading='lazy';marks.append(logo);});
   copy.append(name,detail);b.append(indicator,copy,marks);buttons.append(b);nodes.push({choice,b,name,detail});
   b.addEventListener('click',async()=>{
    const order=checkoutOrder();
    if(openingPayment||preparingWallet)return;
    if(order?.paypalOrderId&&choice.provider!=='paypal'&&!await switchPaypal(choice.id))return;
    if(pendingAirwallex(order)&&!matchesActiveMethod(order,choice)){
     void switchPayment(choice.id);
     return;
    }
    if(openingPayment||preparingWallet)return;
    selected=choice.id;warning.textContent='';
    if(choice.qr==='wechatpay'&&!preview())void loadWechatCapability();
    refresh();
    // Selecting a method never starts a payment. The explicit payment button prepares its session.
   });
  }
  const more=el('button','tsun-method-more');
  more.type='button';
  more.setAttribute('aria-controls',buttons.id);
  wrap.insertBefore(more,warning);
  let expanded=false,lastLayout='',ordered=[];
  function arrangeMethods(){
   const region=document.getElementById('checkoutShippingDestination')?.value||checkoutOrder()?.shippingDestination||'HK';
   const wallet=os==='ios'?'apple':os==='android'?'google':'';
   const top=region==='HK'?[wallet,'card','fps','alipayhk']:
     region==='CN'?['wechat','alipay','card','unionpay']:[wallet,'card','paypal'];
   const key=top.join('/');
   if(lastLayout!==key){
    lastLayout=key;
    const rank=id=>top.includes(id)?top.indexOf(id):top.length;
    ordered=[...nodes].sort((a,b)=>rank(a.choice.id)-rank(b.choice.id));
    for(const {b} of ordered)buttons.append(b);
   }
   let extra=false;
   for(const {choice,b} of ordered){
    const secondary=choice.id!==selected&&!top.includes(choice.id);
    b.dataset.additional=secondary?'yes':'no';
    if(secondary)extra=true;
    b.hidden=secondary&&!expanded;
   }
   more.hidden=!extra;
   more.setAttribute('aria-expanded',String(expanded));
   more.textContent=expanded?msg('收起付款方式  −','Show fewer payment methods  −'):msg('其他付款方式  ＋','More payment methods  ＋');
  }
  more.addEventListener('click',()=>{
   expanded=!expanded;
   arrangeMethods();
   if(expanded){
    const first=ordered.find(({b})=>b.dataset.additional==='yes');
    first?.b.focus({preventScroll:true});
    first?.b.scrollIntoView({block:'nearest'});
   }else{
    more.scrollIntoView({block:'nearest'});
   }
  });
  window.addEventListener('tsun-shipping-updated',arrangeMethods);
  function refresh(){
   const order=checkoutOrder();
   const busy=openingPayment||preparingWallet||stripeBtn.disabled||paypalBtn.disabled||Boolean(airwallexBtn?.disabled);
   const pending=pendingAirwallex(order);
   const active=pending&&directMethod(order);
   if(active)selected=available.find(choice=>choice.qr===active)?.id||selected;
   if(!available.some(choice=>choice.id===selected))selected='card';
   const choice=available.find(choice=>choice.id===selected);
   if(choice?.qr==='wechatpay'&&wechatCapabilityState==='unknown'&&!preview())void loadWechatCapability();
   const mobileWallet=Boolean(os&&choice?.qr&&choice.qr!=='fps'&&(choice.qr!=='wechatpay'||wechatH5===true&&!embeddedBrowser));
   const resumedWallet=Boolean(active&&order.airwallexWalletRedirect);
   heading.textContent=msg('選擇付款方式','Choose a payment method');
   subtitle.textContent=msg('安全加密付款 · Secure checkout','Secure checkout · Choose how to pay');
   continueButton.textContent=msg('確認付款','Continue to payment');
   if(choice?.id==='card'){
    subtitle.textContent=msg('安全輸入銀行卡資料。付款時可能需要銀行驗證。','Enter your card securely. Your bank may ask you to verify the payment.');
    continueButton.textContent=msg('輸入銀行卡資料','Enter card details');
   }else if(isWallet(choice?.id)){
    subtitle.textContent=msg('選擇下方 '+choice.en+' 按鈕，於錢包中確認付款。','Use the '+choice.en+' button below to confirm in your wallet.');
   }
   if(choice?.id==='paypal'&&order?.paypalLastStatus==='APPROVED')continueButton.textContent=msg('完成 PayPal 付款','Complete PayPal payment');
   if(choice?.provider==='airwallex'){
    subtitle.textContent=msg('在 Airwallex 付款頁選擇 '+choice.en+'.','Choose '+choice.en+' on the Airwallex payment page.');
    if(choice.id==='unionpay'){
     subtitle.textContent=msg('於銀聯付款頁輸入銀聯卡資料。','Enter your card details on the UnionPay payment page.');
     continueButton.textContent=msg('使用銀聯付款','Pay with UnionPay');
    }
   }
   if(active||(choice?.qr&&qrAvailability.get(choice.qr)!==false&&!pending&&!preview())){
    subtitle.textContent=choice.qr==='fps'
     ?msg('用香港銀行 App 掃描轉數快二維碼。','Scan the FPS QR code with your Hong Kong banking app.')
     :msg('用 '+choice.zh+' App 掃描付款二維碼。','Scan the QR code with the '+choice.en+' app.');
    continueButton.textContent=qrOrder===order&&Date.now()>=qrExpires
     ?msg('更新付款二維碼','Refresh payment QR code')
     :msg('顯示付款二維碼','Show '+choice.en+' QR code');
    if(mobileWallet&&(resumedWallet||!pending||qrOrder!==order)){
     subtitle.textContent=msg('確認後前往 '+choice.zh+'。付款後會返回此訂單核對。','Continue to '+choice.en+'. We’ll check this order when you return.');
     continueButton.textContent=msg('前往 '+choice.zh,'Continue to '+choice.en);
     if(choice.qr==='wechatpay'&&resumedWallet&&qrOrder===order&&Date.now()>=qrExpires){
      subtitle.textContent=msg('付款連結已過期。如已付款，請先查詢付款狀態；否則可重新開啟微信付款。',
       'This payment link expired. If you paid, check the payment status; otherwise reopen WeChat Pay.');
      continueButton.textContent=msg('重新開啟微信付款','Reopen WeChat Pay');
     }
    }
    if(os&&choice.qr==='fps'){
     subtitle.textContent=msg('儲存付款二維碼，再用支援相簿匯入的銀行 App 付款。','Save the FPS code and import it in a supported banking app.');
    }
   }else if(pending){
    subtitle.textContent=msg('此訂單已有付款連結。更換付款方式時，系統會先核對並關閉原連結。',
      'This order has a payment link. We’ll check and close it before you switch payment methods.');
    if(choice?.id==='unionpay'&&order.airwallexSessionKind==='unionpay'){
     subtitle.textContent=order.airwallexSessionExpired
      ?msg('銀聯付款頁已過期。可重新開啟銀聯付款。','The UnionPay payment page expired. You can start UnionPay again.')
      :msg('此訂單已有銀聯付款頁。可繼續銀聯付款或更換付款方式。',
       'This order has a UnionPay payment page. Continue with UnionPay or change payment methods.');
    }else if(choice?.qr)continueButton.textContent=msg('顯示付款二維碼','Show '+choice.en+' QR code');
   }
   if(choice?.qr==='wechatpay'&&(!pending||active)&&!preview()){
    if(embeddedBrowser){
     subtitle.textContent=msg('請在 Safari 或 Chrome 開啟此訂單，或使用另一部手機掃碼付款。','Open this order in Safari or Chrome, or scan the code using another phone.');
     continueButton.textContent=msg('顯示微信付款二維碼','Show WeChat Pay QR code');
    }else if(wechatCapabilityState==='loading'){
     subtitle.textContent=msg('正在核對微信付款方式…','Checking WeChat Pay options…');
     continueButton.textContent=msg('繼續微信付款','Continue with WeChat Pay');
    }else if(wechatCapabilityState==='error'){
     subtitle.textContent=msg('暫時未能核對微信付款方式。請重試或選擇其他付款方式。','We couldn’t check WeChat Pay options. Try again or choose another payment method.');
     continueButton.textContent=msg('重試微信付款','Retry WeChat Pay');
    }else if(qrAvailability.get('wechatpay')===false){
     subtitle.textContent=msg('微信付款暫時無法使用。請稍後重試或選擇其他付款方式。','WeChat Pay is temporarily unavailable. Try again later or choose another payment method.');
    }else if(os&&wechatH5===false){
     subtitle.textContent=msg('可使用微信付款二維碼，或選擇其他付款方式。','Use a WeChat Pay QR code or choose another payment method.');
    }
   }
   if(recover){
    recover.hidden=!pending||!order.airwallexSessionId;
    recover.disabled=openingPayment;
    recover.textContent=msg('查詢 Airwallex 付款狀態','Check Airwallex payment status');
   }
   foot.textContent=msg('付款由安全支付服務商處理','Payments processed securely');
   qrInstructions.textContent=os
    ?msg('可儲存或長按保存二維碼。若付款 App 支援從相簿掃碼，請匯入圖片並核對金額；否則請用另一部手機掃碼。','Save or touch and hold the QR code. If your payment app supports scanning from Photos, import it and check the amount; otherwise scan with another phone.')
    :msg('請在付款 App 確認金額後付款。','Check the amount in your app before approving payment.');
   qrImage.alt=msg('付款二維碼','Payment QR code');
   qrBox.hidden=!active||qrOrder!==order||resumedWallet;
   if(qrPhotoSource&&!currentQrPhoto())clearQrPhoto();
   saveQr.textContent=os==='ios'?msg('儲存至相片','Save to Photos'):msg('儲存圖片','Save image');
   saveQr.hidden=qrBox.hidden||!os||qrImage.hidden||!qrPhotoSource;
   saveQr.disabled=sharingPhoto;
   saveTitle.textContent=saveQr.textContent;
   saveHelp.textContent=msg('長按下方二維碼，再選「儲存影像」或「加入相片」。儲存後關閉此視窗，回到付款 App 從相簿選取。',
    'Touch and hold the QR code below, then choose Save Image or Save to Photos. Close this window after saving, then select the image from Photos in your payment app.');
   saveImage.alt=qrImage.alt;
   closeSave.textContent=msg('返回付款','Back to payment');
   changeMethod.hidden=!pending;
   changeMethod.disabled=openingPayment;
   changeMethod.textContent=msg('更換付款方式','Change payment method');
   checkStripe.hidden=!order?.stripeCheckoutPending||order.stripeSessionRetired||order.paymentStatus==='paid'||!stripeReturnUrl(order);
   checkStripe.disabled=Boolean(busy);
   checkStripe.textContent=msg('查詢付款狀態','Check payment status');
   checkPaypal.hidden=!order?.paypalOrderId||order.paymentStatus==='paid';checkPaypal.disabled=Boolean(busy);
   checkPaypal.textContent=msg('查詢 PayPal 付款狀態','Check PayPal payment status');
   const bound=boundPaymentEmail(order);
   editEmail.hidden=!bound||order?.paymentStatus==='paid';editEmail.disabled=Boolean(busy);
   editEmail.textContent=msg('修改付款電郵','Change payment email');
   if(emailInput){
    emailInput.readOnly=Boolean(confirmationLocked||busy||bound);
    if(bound&&emailInput.value!==bound){emailInput.value=bound;state.customerEmail=bound;}
   }
   if(preview())continueButton.textContent=msg('檢視付款介面（不會扣款）','Preview only · No charge');
   if(!warmedWallet&&!preview()&&!MERCHANT_ORDER_MODE&&!LOCAL_FILE_REVIEW&&!PROFILE_PREVIEW_MODE&&order&&panel.closest('#checkout')?.classList.contains('active')){
    warmedWallet=true;void import('/assets/tsun-express-wallet.mjs?v=3').then(module=>module.preloadWallet()).catch(()=>{});
   }
   if(wallet&&!walletCurrent(wallet))discardWallet();
   // A card or wallet opens inside the list, often a screen away from the footer.
   const helpHost=wallet?walletArea:wrap;
   if(paymentHelp&&paymentHelp.parentNode!==helpHost)helpHost.append(paymentHelp);
   continueButton.hidden=false;
   if(wallet){
    const row=nodes.find(node=>node.choice.id===selected)?.b;
    if(row&&row.nextElementSibling!==walletArea)row.after(walletArea);
    let status=wallet.message||'';
    if(wallet.phase==='loading')status=msg('正在載入 '+choice.en+'…','Loading '+choice.en+'…');
    if(wallet.phase==='unavailable')status=msg('此裝置或瀏覽器目前無法使用 '+choice.en+'。請選擇其他付款方式。',
     choice.en+' is unavailable on this device or browser. Please choose another payment method.');
    if(wallet.phase==='error')status=msg('暫時無法載入 '+choice.en+'。請重試或選擇其他付款方式。',
     choice.en+' could not load. Please retry or choose another payment method.');
    if(openingPayment&&confirmationLocked)status=msg('正在確認付款，請稍候…','Confirming your payment. Please wait…');
    walletStatus.textContent=status;
    walletTotal.hidden=!wallet.total||wallet.phase!=='ready';
    walletTotal.textContent=wallet.total?msg('應付金額：','Total: ')+wallet.total:'';
    const canRetry=wallet.phase==='unavailable'||wallet.phase==='error';
    walletHost.hidden=canRetry;
    walletHost.inert=wallet.phase!=='ready';
    cardPay.hidden=wallet.id!=='card'||wallet.phase!=='ready';
    cardPay.disabled=Boolean(busy)||!wallet.total;
    cardPay.textContent=confirmationLocked?msg('正在確認付款…','Confirming payment…'):msg('支付 ','Pay ')+(wallet.total||'');
    continueButton.hidden=!canRetry;
    if(canRetry)continueButton.textContent=msg('重試 '+choice.en,'Retry '+choice.en);
   }else if(isWallet(selected)&&!preview())continueButton.textContent=msg('使用 '+choice.en,'Pay with '+choice.en);
   if(needsDelivery(order)&&!busy)continueButton.hidden=false;
   refreshDeliveryHint();
   // Invalid fields are explained on click; never strand the customer behind a disabled payment button.
   continueButton.disabled=Boolean(busy);
   arrangeMethods();
   nodes.forEach(({choice,b,name,detail})=>{
     name.textContent=zh()?choice.zh:choice.en;detail.textContent=zh()?choice.subZh:choice.subEn;
     b.setAttribute('aria-checked',String(selected===choice.id));
     b.disabled=busy;
   });
  }
  async function checkQr(order){
   if(order!==checkoutOrder()||!directMethod(order)||order.paymentStatus==='paid'||!document.getElementById('checkout')?.classList.contains('active'))return;
   const sessionId=order.airwallexSessionId;
   if(!sessionId||checkingSession===sessionId)return;
   if(Date.now()<qrExpires){
    const remaining=Math.max(1,Math.ceil((qrExpires-Date.now())/1000));
    const time=Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');
    qrStatus.textContent=order.airwallexWalletRedirect
     ?msg('等待付款確認 · 付款連結剩餘 '+time,'Waiting for payment · Payment link expires in '+time)
     :msg('等待付款確認 · 二維碼剩餘 '+time,'Waiting for payment · QR code expires in '+time);
   }
   if(Date.now()>=qrExpires){
    qrImage.hidden=true;
    qrStatus.textContent=order.airwallexWalletRedirect
     ?msg('付款連結已過期。如已付款，請等待確認；否則可重新開啟付款。','Payment link expired. If you paid, wait for confirmation; otherwise reopen payment.')
     :msg('二維碼已過期。可更新二維碼或等待付款確認。','QR code expired. Show a new code or wait for payment confirmation.');
    refresh();
   }
   try{
    if(document.visibilityState==='visible'){
     checkingSession=sessionId;
     const paymentOrder=minimalShippingPaymentOrder(boundPaymentOrder(order));
     const {id}=paymentOrder;
     const response=await fetch('/api/airwallex-confirm-session',{method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({sessionId,order:paymentOrder})});
     const confirmation=await response.json();
     if(order.airwallexSessionId!==sessionId||order!==checkoutOrder())return;
     if(response.ok&&confirmation.paid){
      location.assign('/?recover=1&order_id='+encodeURIComponent(id));
      return;
     }
    }
   }catch{}
   finally{if(checkingSession===sessionId)checkingSession=undefined;}
   if(order.airwallexSessionId===sessionId&&Date.now()<qrExpires+2*60*1000){
    clearTimeout(qrTimer);
    qrTimer=setTimeout(()=>checkQr(order),10000);
   }
  }
  async function switchPayment(next){
   const order=checkoutOrder();
   if(!pendingAirwallex(order)||openingPayment||preview())return false;
   const method=directMethod(order)||order.airwallexSessionKind||'payment_link';
   openingPayment=true;
   warning.textContent=msg('正在核對並取消原付款…','Checking and cancelling the previous payment…');
   refresh();
   try{
    const bound=boundPaymentOrder(order);
    const {id,airwallexSessionId,airwallexFpsAttempt}=bound;
    const response=await fetch(qrEndpoint(method),{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(60000),
     body:JSON.stringify({action:'cancel',order:{...minimalShippingPaymentOrder(bound),airwallexSessionId,airwallexFpsAttempt}})});
    const result=await response.json();
    if(order!==checkoutOrder())return false;
    if(response.ok&&result.paid&&result.id){
     clearTimeout(qrTimer);
     order.airwallexSessionId=result.id;
     updateStoredOrder(order);
     location.assign('/?recover=1&order_id='+encodeURIComponent(id));
     return false;
    }
    if(!response.ok||!result.cancelled||!Number.isInteger(result.attempt))throw Error();
    clearTimeout(qrTimer);
    delete order.airwallexSessionId;
    delete order.airwallexSessionKind;
    delete order.airwallexSessionExpired;
    delete order.airwallexPaymentUrl;
    delete order.airwallexFpsStarted;
    delete order.airwallexQrMethod;
    delete order.airwallexSelectedMethod;
    delete order.airwallexWalletRedirect;
    order.airwallexCheckoutPending=false;
    order.airwallexFpsAttempt=result.attempt;
    updateStoredOrder(order);
    history.replaceState({},document.title,'/?checkout_resume='+encodeURIComponent(id));
    qrOrder=null;
    qrImage.removeAttribute('src');
    clearQrPhoto();
    selected=next;
    if(next==='wechat'&&!preview())void loadWechatCapability();
    warning.textContent='';
    refresh();
    nodes.find(node=>node.choice.id===next)?.b.scrollIntoView({block:'nearest',behavior:'smooth'});
    return true;
   }catch{
    warning.textContent=msg('付款服務暫未確認取消。若你已付款，請等待確認。稍後可再試更換付款方式。',
     'Cancellation is still awaiting confirmation. If you paid, wait for confirmation. Try changing methods again shortly.');
    return false;
   }finally{
    openingPayment=false;
    refresh();
   }
  }
  async function openDirectPayment(order,choice){
   clearTimeout(qrTimer);
   clearQrPhoto();
   order.airwallexQrMethod=choice.qr;order.airwallexSelectedMethod=choice.id;
   if(choice.qr==='fps')order.airwallexFpsStarted=true;
   updateStoredOrder(order);
   const response=await fetch(qrEndpoint(choice.qr),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({order,mobileOs:os,paymentContext})});
   const result=await response.json().catch(()=>({}));
   if(!response.ok||!result.id)throw Error(result.error||(choice.qr==='wechatpay'?'WeChat Pay is temporarily unavailable.':'QR payment is temporarily unavailable.'));
   if(order!==checkoutOrder())return;
   order.airwallexSessionId=result.id;order.airwallexCheckoutPending=true;
   if(result.redirectUrl)order.airwallexWalletRedirect=true;
   else if(result.qrImage)delete order.airwallexWalletRedirect;
   updateStoredOrder(order);
   const resume='/?recover=1&order_id='+encodeURIComponent(order.id);
   history.replaceState({},document.title,resume+(fpsTest?'&fps_direct=1':''));
   if(result.paid){location.assign('/?recover=1&order_id='+encodeURIComponent(order.id));return;}
   qrOrder=order;qrExpires=result.expiresAt||Date.now()+60000;
   if(result.redirectUrl){
    if(!/^https:\/\/(?:api\.airwallex\.com|wx\.tenpay\.com)\//i.test(result.redirectUrl))throw Error('Invalid Airwallex payment URL');
    if(choice.qr==='wechatpay'&&embeddedBrowser){
     warning.textContent=msg('請在 Safari 或 Chrome 開啟此訂單，再繼續微信付款。','Open this order in Safari or Chrome to continue with WeChat Pay.');refresh();return;
    }
    location.assign(result.redirectUrl);
    return;
   }
   qrImage.hidden=!result.qrImage;
   if(result.qrImage){
    qrImage.src=result.qrImage;
    prepareQrPhoto(result.qrImage);
    if(os&&choice.qr!=='fps')warning.textContent=choice.qr==='wechatpay'
     ?embeddedBrowser
      ?msg('請在 Safari 或 Chrome 開啟此訂單，或使用另一部手機掃碼付款。','Open this order in Safari or Chrome, or scan the code using another phone.')
      :msg('請使用下方微信付款二維碼。若付款 App 無法從相簿掃碼，可使用另一部手機或選擇其他付款方式。','Use the WeChat Pay QR code below. If your payment app cannot scan from Photos, use another phone or choose another payment method.')
     :msg('未能直接開啟付款 App。可使用支援的掃碼方式或更換付款方式。','The app could not be opened directly. Use a supported QR payment option or choose another payment method.');
   }
   qrStatus.textContent=msg('等待付款確認…','Waiting for payment confirmation…');
   refresh();
   qrBox.scrollIntoView({block:'nearest',behavior:'smooth'});
   qrTimer=setTimeout(()=>checkQr(order),10000);
  }
  continueButton.addEventListener('click',async()=>{
   if(needsDelivery(checkoutOrder())){showDelivery();return;}
   const choice=available.find(x=>x.id===selected);
   if(preview()){
     warning.textContent=msg('這是 Preview 測試版，已停用真實付款。正式上線前需完成測試。','This is a Preview build. Live payments are disabled to protect customers.');
     return;
   }
   const order=checkoutOrder();
   if(!order||!choice||openingPayment||stripeBtn.disabled||paypalBtn.disabled||airwallexBtn?.disabled)return;
   if(order?.paymentStatus==='paid'){warning.textContent=msg('此訂單已付款，無需再次支付。','This order is already paid.');return;}
   if(order?.paypalOrderId&&choice.provider!=='paypal'&&!await switchPaypal(choice.id))return;
   if(pendingAirwallex(order)&&!matchesActiveMethod(order,choice)){
    if(!await switchPayment(choice.id)||(!choice.qr&&choice.id!=='unionpay'))return;
   }
   if(pendingAirwallex(order)&&choice.provider!=='airwallex')return;
   if(isInlineStripe(choice.id)){
    if(!wallet||wallet.phase==='unavailable'||wallet.phase==='error')await prepareWallet(choice);
    return;
   }
   if(choice.provider==='airwallex'){
    warning.textContent='';
    openingPayment=true;
    refresh();
    try{
     if(choice.qr==='wechatpay'){
      if(!await loadWechatCapability()){
       warning.textContent=msg('暫時未能核對微信付款方式。請稍後重試。','We couldn’t check WeChat Pay options. Please try again.');
       return;
      }
     }else if(choice.qr&&!order?.airwallexSessionId&&!qrAvailability.has(choice.qr)){
      try{
       const response=await fetch(qrEndpoint(choice.qr));
       const result=await response.json();
       if(!response.ok||typeof result.enabled!=='boolean')throw Error();
       qrAvailability.set(choice.qr,result.enabled);
      }catch{
       warning.textContent=msg('暫時未能開啟掃碼付款。請稍後重試。','QR payment is temporarily unavailable. Please try again.');
       return;
      }
     }
     const direct=choice.qr&&(directMethod(order)===choice.qr||(qrAvailability.get(choice.qr)&&!order?.airwallexSessionId));
     if(choice.qr&&!direct){
      warning.textContent=choice.qr==='wechatpay'
       ?msg('微信付款暫時無法使用。請稍後重試或選擇其他付款方式。','WeChat Pay is temporarily unavailable. Try again or choose another payment method.')
       :msg('暫時未能開啟掃碼付款。請稍後重試或選擇其他付款方式。','QR payment is temporarily unavailable. Try again or choose another payment method.');
      return;
     }
     await startAirwallexCheckout(choice.id,direct?order=>openDirectPayment(order,choice):undefined);
    }
    finally{openingPayment=false;refresh();}
   }else if(choice.provider==='paypal'){
    if(order?.stripeSessionId&&!order.stripeSessionRetired){
      // Do not leave an open Stripe link behind when moving to a different gateway.
      openingPayment=true;refresh();
      try{
        const response=await fetch('/api/create-checkout-session',{method:'POST',
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({action:'retireStripeSession',order,sessionId:order.stripeSessionId})});
        const result=await response.json().catch(()=>({}));
        if(!response.ok||!result.retired)throw new Error(result.error||'Unable to close previous checkout');
        order.stripeSessionRetired=true;order.stripeCheckoutPending=false;
        if(typeof updateStoredOrder==='function')updateStoredOrder(order);
      }catch(error){
        warning.textContent=msg('原付款狀態尚未確認，為避免重複扣款，請勿再付款。','The earlier checkout could not be safely closed. Please check its status before retrying.');
        return;
      }finally{openingPayment=false;refresh();}
    }
    warning.textContent='';paypalBtn.click();
   }
  });
  refresh();
  const launchState=new MutationObserver(refresh);
  for(const button of [paypalBtn,stripeBtn,airwallexBtn]){
   if(button)launchState.observe(button,{attributes:true,attributeFilter:['disabled']});
  }
  new MutationObserver(refresh).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  window.addEventListener('tsun-payment-updated',refresh);
  window.addEventListener('tsun-shipping-updated',refreshDeliveryHint);
  // Refresh when checkout is shown. Rewriting a focused button during a tap
  // can break the press/release sequence in a mobile browser.
  const checkout=panel.closest('#checkout');
  if(checkout)new MutationObserver(refresh).observe(checkout,{attributes:true,attributeFilter:['class']});
  window.addEventListener('pageshow',event=>{
   if(event.persisted&&confirmationLocked){
    lockConfirmation(false);openingPayment=false;discardWallet();
    warning.textContent=msg('請先查詢上一筆付款狀態，再決定是否重試。','Check your previous payment status before trying again.');
   }
   refresh();
  });
  document.addEventListener('visibilitychange',()=>{
   if(os&&qrOrder&&document.visibilityState==='visible')void checkQr(qrOrder);
  });
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
