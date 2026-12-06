/* Included in the storefront runtime by patch-payment-recovery.py. */
function paymentRecoveryCopy(zh,en){
 return String(window.TsunI18n?.locale||document.documentElement.lang||'en').toLowerCase().startsWith('zh')?zh:en;
}
function boundPaymentEmail(order){
 if(!order)return '';
 return order.airwallexSessionEmail||order.paypalSessionEmail||
  ((order.airwallexSessionId||order.airwallexSessionKind||order.airwallexQrMethod||order.paypalOrderId)?order.customerEmail:'')||'';
}
function rememberPaymentBinding(order,provider){
 const prefix=provider==='paypal'?'paypal':'airwallex';
 if(!order[prefix+'SessionEmail'])order[prefix+'SessionEmail']=order.customerEmail;
 if(!order[prefix+'SessionItems'])order[prefix+'SessionItems']=(order.items||[]).map(item=>({designVersion:item.designVersion,decorItems:cloneDecorItems(item.decorItems)}));
 updateStoredOrder(order);
}
function boundPaymentOrder(order,provider='airwallex'){
 const prefix=provider==='paypal'?'paypal':'airwallex';
 return {...order,customerEmail:order[prefix+'SessionEmail']||order.customerEmail,
  items:order[prefix+'SessionItems']||order.items};
}
function minimalShippingPaymentOrder(order){
  const {id,customerEmail,items,pricingVersion,shippingDestination,shipName,shipPhone,shipAddress,
    shippingStreet,shippingCity,shippingRegion,shippingPostalCode}=order;
  return {id,customerEmail,items:items.map(({designVersion,decorItems})=>({designVersion,decorItems})),
    pricingVersion,shippingDestination,shipName,shipPhone,shipAddress,shippingStreet,shippingCity,shippingRegion,shippingPostalCode};
}

function handlePaymentEmailInput(input){
 const bound=boundPaymentEmail(currentOrder);
 if(bound){input.value=bound;state.customerEmail=bound;return;}
 state.customerEmail=input.value.trim();
 if(currentOrder){currentOrder.customerEmail=state.customerEmail;updateStoredOrder(currentOrder);}
}
function validateCustomerEmail(){
 const input=document.getElementById('customerEmail');
 const bound=boundPaymentEmail(currentOrder);
 const email=(bound||input?.value||state.customerEmail||'').trim();
 if(input)input.value=email;
 if(!input||!email||!input.checkValidity()){
  toast(paymentRecoveryCopy('請填寫有效電郵，以便接收訂單通知。','Enter a valid email address for your order updates.'));
  input?.scrollIntoView({behavior:'smooth',block:'center'});input?.focus();input?.reportValidity();return false;
 }
 state.customerEmail=email;
 if(currentOrder){currentOrder.customerEmail=email;updateStoredOrder(currentOrder);}
 return true;
}
function renewCheckoutForEmail(order){
 if(order!==currentOrder||order.paymentStatus==='paid')throw new Error('This checkout cannot be changed.');
 // Copy customer designs, never payment capabilities or successful-payment flags.
 const next=JSON.parse(JSON.stringify(order));
 for(const key of Object.keys(next)){
  if(/^(airwallex|paypal|stripe|payment|paid|checkout|completionMail|customerEmailStatus|productionStatus|cloudProfile|profileNeedsReplacement|nfcStatus)/i.test(key))delete next[key];
 }
 const date=new Date();
 const day=date.getFullYear()+String(date.getMonth()+1).padStart(2,'0')+String(date.getDate()).padStart(2,'0');
 next.id='TS'+day+'-'+crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
 delete next.shippingPaymentStarted;
 next.createdAt=date.toISOString();next.status='待付款';next.payMethod='PayPal';
 next.pricing=calculateOrderPricing(next.items||[]);
 order.checkoutSupersededBy=next.id;updateStoredOrder(order);
 currentOrder=next;cartDesigns=next.items||[];currentCartIndex=0;
 state.customerEmail=next.customerEmail||'';
 updateStoredOrder(next);renderPaymentOrder(next);
 history.replaceState({},document.title,'/?checkout_resume='+encodeURIComponent(next.id));
 return next;
}
function paypalRequestCredentials(order){
 return {orderId:order.id,paypalOrderId:order.paypalOrderId,paymentToken:order.paypalPaymentToken,
  checkoutToken:order.paypalCheckoutToken};
}
function clearRetiredPaypalAttempt(order){
 order.previousPaypalOrderId=order.paypalOrderId;
 for(const key of ['paypalOrderId','paypalPaymentToken','paypalCheckoutToken','paypalLastStatus','paypalReturnUrl'])delete order[key];
 order.paypalCheckoutPending=false;updateStoredOrder(order);
 window.dispatchEvent(new Event('tsun-payment-updated'));
}
async function ensurePaypalCredentials(order){
 if(order.paypalPaymentToken||order.paypalCheckoutToken)return;
 // Upgrade a saved checkout without creating, approving or capturing a payment.
 const response=await fetch(PAYPAL_CREATE_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({resumeOnly:true,order:boundPaymentOrder(order,'paypal')}),signal:AbortSignal.timeout(30000)});
 const result=await response.json().catch(()=>({}));
 if(!response.ok||!result.paymentToken||result.id!==order.paypalOrderId)throw new Error(result.error||paymentRecoveryCopy('未能恢復 PayPal 付款，請稍後再查詢。','This PayPal payment could not be restored. Please check again.'));
 order.paypalPaymentToken=result.paymentToken;updateStoredOrder(order);
}
function acceptPaypalPayment(order,result){
 if(!result.paid||!result.orderToken)return false;
 order.isDemo=result.mode==='sandbox';order.status='已付款';order.paymentStatus='paid';order.payMethod='PayPal';
 order.paypalOrderToken=result.orderToken;order.paypalCheckoutPending=false;
 order.paymentTransactionId=result.captureId;order.paidAmountCents=result.amountTotal;
 order.paidAt=new Date().toISOString();order.nfcStatus=order.nfcStatus||'等待客户填写';
 updateStoredOrder(order);
 if(order!==currentOrder)return true;
 preparePaidOrderScreen(order);if(!state.nfcProfile.breed)syncNfcBreedFromSelection();go('orderSuccess');
 history.replaceState({},document.title,location.pathname+location.hash);openPaymentSuccess();
 if(!order.isDemo)startPaymentEmail(order);
 return true;
}
async function checkPaypalPayment(order=currentOrder,{retire=false}={}){
 if(!order?.paypalOrderId||order.paymentStatus==='paid')return {paid:order?.paymentStatus==='paid'};
 await ensurePaypalCredentials(order);
 const response=await fetch(PAYPAL_CREATE_ENDPOINT,{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:retire?'retire':'status',...paypalRequestCredentials(order)}),signal:AbortSignal.timeout(45000)});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(result.error||paymentRecoveryCopy('PayPal 狀態尚待核實，請稍後再試。','The PayPal status is still being checked. Please try again.'));
 if(acceptPaypalPayment(order,result))return result;
 if(result.paymentToken)order.paypalPaymentToken=result.paymentToken;
 order.paypalLastStatus=result.status||order.paypalLastStatus;
 if(result.retired){
  clearRetiredPaypalAttempt(order);
 }else order.paypalCheckoutPending=true;
 updateStoredOrder(order);
 window.dispatchEvent(new Event('tsun-payment-updated'));
 return result;
}
async function confirmPaypalPayment(order){
 await ensurePaypalCredentials(order);
 const response=await fetch(PAYPAL_CAPTURE_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(paypalRequestCredentials(order)),signal:AbortSignal.timeout(45000)});
 const result=await response.json().catch(()=>({}));
 if(response.ok&&result.retired&&result.reason==='INSTRUMENT_DECLINED'){
  clearRetiredPaypalAttempt(order);
  throw new Error(paymentRecoveryCopy('PayPal 拒絕了這次付款。請重新選擇付款方式。','PayPal declined this payment. Please choose a payment method again.'));
 }
 if(!response.ok||!acceptPaypalPayment(order,result))throw new Error(result.error||paymentRecoveryCopy('付款結果尚待核實，請查詢狀態。','The payment result is not yet confirmed. Please check its status.'));
}
async function startPaypalCheckout(){
 if(typeof MERCHANT_ORDER_MODE!=='undefined'&&MERCHANT_ORDER_MODE)return;
 if(!ensureCheckoutProfiles())return;
 if(currentOrder&&!validateOrderPhoneConfirmations(currentOrder.items||[captureTagDesign()]))return;
 if(LOCAL_FILE_REVIEW||PROFILE_PREVIEW_MODE)return;
 if(!currentOrder||!validateCustomerEmail()||currentOrder.paymentStatus==='paid')return;
 const order=currentOrder,button=document.getElementById('paypalPayBtn');
 if(button?.disabled)return;
 if(button){button.disabled=true;button.textContent=paymentRecoveryCopy('正在開啟 PayPal…','Opening PayPal…');}
 rememberPaymentBinding(order,'paypal');
 try{
  if(order.paypalLastStatus==='APPROVED'){
   await confirmPaypalPayment(order);return;
  }
  rememberCheckoutLanguage(order);order.payMethod='PayPal';order.status='等待付款';
  order.pricing=calculateOrderPricing(order.items||[]);updateStoredOrder(order);
  const response=await fetch(PAYPAL_CREATE_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({order,locale:order.language==='zh-Hant'?'zh-HK':'en-HK'}),signal:AbortSignal.timeout(45000)});
  const result=await response.json().catch(()=>({}));
  if(!response.ok||!result.id||!result.paymentToken)throw new Error(result.error||'PayPal is temporarily unavailable.');
  order.paypalOrderId=result.id;order.paypalPaymentToken=result.paymentToken;
  order.paypalCheckoutPending=true;order.paypalLastStatus=result.status||'CREATED';
  if(result.returnUrl)order.paypalReturnUrl=result.returnUrl;
  updateStoredOrder(order);
  if(order!==currentOrder)return;
  if(result.status==='APPROVED'){
   toast(paymentRecoveryCopy('PayPal 已批准付款。請點「完成 PayPal 付款」繼續。','PayPal approved this payment. Choose Complete PayPal payment to finish.'),9000);return;
  }
  if(!/^https:\/\/([^/]+\.)?paypal\.com\//i.test(result.url||''))throw new Error('PayPal did not return a valid checkout URL.');
  history.replaceState({},document.title,'/?paypal_return=cancelled&order_id='+encodeURIComponent(order.id));
  leaveForHostedCheckout(result.url,button);
 }catch(error){toast(error.message||paymentRecoveryCopy('PayPal 暫時無法使用，請稍後再試。','PayPal is temporarily unavailable. Please try again.'),9000);}
 finally{if(button)button.disabled=false;if(currentOrder===order)renderPaymentOrder(order);window.dispatchEvent(new Event('tsun-payment-updated'));}
}
async function handlePaypalReturn(){
 if(PROFILE_PREVIEW_MODE)return;
 const params=new URLSearchParams(location.search),outcome=params.get('paypal_return');
 if(!['success','cancelled'].includes(outcome)&&params.get('paypal_recover')!=='1')return;
 document.getElementById('tsunEnterGate')?.remove();
 const order=await restoreReturnedCheckout(params.get('order_id'),'paypal');
 if(!order)return;
 currentOrder=order;cartDesigns=order.items||[];currentCartIndex=0;
 applyTagDesign({...order.items?.[0],nfcProfile:order.nfcProfile});
 if(params.get('checkout_token'))order.paypalCheckoutToken=params.get('checkout_token');
 rememberPaymentBinding(order,'paypal');go('checkout');renderPaymentOrder(order);scrollReturnedCheckout();
 if(order.paymentStatus==='paid'&&order.paypalOrderToken){preparePaidOrderScreen(order);go('orderSuccess');return;}
 if(!order.paypalOrderId){showCheckoutReturnNotice(paymentRecoveryCopy('已返回付款頁，可選擇付款方式。','You are back at checkout. Choose a payment method.'));return;}
 if(params.get('token')&&params.get('token')!==order.paypalOrderId){
  showCheckoutReturnNotice(paymentRecoveryCopy('此 PayPal 頁面屬於較早的付款。請核對目前訂單的付款狀態。','This PayPal page belongs to an earlier payment. Check the current order status.'));return;
 }
 try{
  // Only PayPal's successful approval return can start capture automatically.
  // Cancel, browser Back and the status button always use read-only retrieval.
  if(outcome==='success'&&params.get('token')===order.paypalOrderId){await confirmPaypalPayment(order);return;}
  const result=await checkPaypalPayment(order,{retire:outcome==='cancelled'});
  if(result.paid)return;
  showCheckoutReturnNotice(result.retired
   ?paymentRecoveryCopy('已關閉這次 PayPal 付款，可重新選擇付款方式。','This PayPal checkout is closed. Choose another payment method.')
   :paymentRecoveryCopy('PayPal 付款尚待確認。可查詢狀態或繼續原付款。','The PayPal payment is not confirmed. Check its status or continue the existing payment.'));
 }catch(error){showCheckoutReturnNotice(error.message||paymentRecoveryCopy('尚未確認付款，請先查詢狀態。','Payment is not confirmed. Please check the status.'));}
 finally{if(currentOrder===order)renderPaymentOrder(order);window.dispatchEvent(new Event('tsun-payment-updated'));}
}
function openPaymentSuccess(){
 const modal=document.getElementById('paymentSuccessModal'),method=document.getElementById('paymentSuccessMethod'),button=document.getElementById('paymentSuccessContinue');
 const provider=['Stripe','PayPal','Airwallex'].includes(currentOrder?.payMethod)?currentOrder.payMethod:'';
 if(method)method.textContent=paymentRecoveryCopy((provider?provider+' ':'')+'付款成功',provider?'Payment successful · '+provider:'Payment successful');
 if(modal)modal.hidden=false;if(button)button.focus();
}
const completionMailTasks=new Map();
function completionMailRequest(order,action){
 const paypal=order.payMethod==='PayPal',stripe=order.payMethod==='Stripe';
 return fetch(paypal?PAYPAL_EMAIL_ENDPOINT:stripe?STRIPE_EMAIL_ENDPOINT:AIRWALLEX_EMAIL_ENDPOINT,{
  method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(45000),
  body:JSON.stringify({action,type:'order_completed',order,paypalOrderId:order.paypalOrderId,
   sessionId:stripe?order.stripeSessionId:order.airwallexSessionId,
   orderToken:paypal?order.paypalOrderToken:stripe?order.stripeOrderToken:order.airwallexOrderToken})
 }).then(async response=>({...await response.json().catch(()=>({})),ok:response.ok,httpStatus:response.status}));
}
function saveCompletionMailResult(order,result){
 if(result.ok===false&&order.completionMailQueued){renderCompletionMailStatus(order);return;}
 const sent=result.customerSent&&result.merchantSent;
 order.completionMailState=result.demo?'demo':sent?'sent':result.queued||result.pending?'queued':'retry';
 order.completionMailQueued=Boolean(result.queued||result.pending||sent);
 order.productionStatus=result.demo?'演示未发送':result.merchantSent?'已发送商户':result.queued||result.pending?'商户通知处理中':'订单通知待重试';
 order.customerEmailStatus=result.demo?'演示未发送':result.customerSent?'已发送订单及档案':result.queued||result.pending?'订单邮件处理中':'发送失败';
 updateStoredOrder(order);renderCompletionMailStatus(order);
}
function renderCompletionMailStatus(order){
 const anchor=document.getElementById('completeOrderBtn')?.parentElement;
 if(!anchor)return;
 let box=document.getElementById('completionMailStatus');
 if(!box){
  box=document.createElement('div');box.id='completionMailStatus';box.className='tsun-completion-mail';
  const text=document.createElement('p');text.setAttribute('role','status');text.setAttribute('aria-live','polite');
  const button=document.createElement('button');button.type='button';button.className='secondary';
  button.addEventListener('click',()=>void retryCompletionMail(currentOrder));box.append(text,button);anchor.before(box);
 }
 const completed=order===currentOrder&&order?.paymentStatus==='paid'&&Boolean(order.cloudProfile)&&
  (order.status==='资料已完善'||order.completionMailState);
 box.hidden=!completed;if(!completed)return;
 const [text,button]=box.children,status=order.completionMailState||'retry';
 const busy=completionMailTasks.has(order.id);
 text.textContent=status==='sent'?paymentRecoveryCopy('訂單資料已保存，顧客及商戶通知已發送。','Order details are saved. Customer and merchant notifications have been sent.')
  :status==='demo'?paymentRecoveryCopy('預覽資料已保存，不會發送郵件。','Preview details are saved. No email will be sent.')
  :status==='queued'?paymentRecoveryCopy('訂單資料已保存，郵件通知正在後台處理。','Order details are saved. Email notifications are being processed.')
  :busy?paymentRecoveryCopy('正在保存訂單通知…','Saving your order notifications…')
  :paymentRecoveryCopy('寵物檔案已保存，訂單通知尚未確認。請重試保存及發送通知。','Your pet profile is saved. Order notifications are not confirmed. Retry saving and sending them.');
 button.hidden=status==='sent'||status==='demo';button.disabled=busy;
 button.textContent=busy?paymentRecoveryCopy('處理中…','Processing…'):paymentRecoveryCopy('重試通知','Retry notifications');
}
async function sendCompletedOrderEmail(order){
 if(PROFILE_PREVIEW_MODE)return {demo:true,customerSent:false,merchantSent:false};
 if(completionMailTasks.has(order.id))return completionMailTasks.get(order.id);
 const task=(async()=>{
  try{
   await orderEmailTasks.get(order.id);
   const files=await prepareProductionFiles(order);
   const attachments=await Promise.all(Object.values(files).map(async file=>({name:file.name,data:await blobToDataUrl(file.blob)})));
   const delivery=await notifyOrderStage(order,'order_completed',attachments);
   saveCompletionMailResult(order,delivery);return delivery;
  }catch{const result={ok:false};saveCompletionMailResult(order,result);return result;}
  finally{completionMailTasks.delete(order.id);renderCompletionMailStatus(order);}
 })();
 completionMailTasks.set(order.id,task);renderCompletionMailStatus(order);return task;
}
async function retryCompletionMail(order){
 if(!order||order.paymentStatus!=='paid'||completionMailTasks.has(order.id))return;
 let needsPayload=false;
 const task=completionMailRequest(order,'retry').then(result=>{
  if(!result.ok){
   if(result.httpStatus===409&&result.error==='notification_payload_required'){needsPayload=true;return result;}
   throw new Error('Notification status is unavailable');
  }
  saveCompletionMailResult(order,result);return result;
 }).catch(()=>{toast(paymentRecoveryCopy('暫時未能查詢通知，已保存的後台任務會繼續處理。可稍後再試。','Notification status is temporarily unavailable. Saved tasks will continue processing. Please try again.'));})
  .finally(()=>{completionMailTasks.delete(order.id);renderCompletionMailStatus(order);});
 completionMailTasks.set(order.id,task);renderCompletionMailStatus(order);
 const result=await task;
 if(needsPayload&&order===currentOrder)return sendCompletedOrderEmail(order);
 return result;
}
async function refreshCompletionMailStatus(order){
 if(!order||order!==currentOrder||order.paymentStatus!=='paid'||!order.cloudProfile||order.status!=='资料已完善'||completionMailTasks.has(order.id))return;
 try{const result=await completionMailRequest(order,'status');if(result.ok&&(result.queued||result.customerSent||result.merchantSent))saveCompletionMailResult(order,result);}catch{}
}
window.addEventListener('pageshow',()=>{if(currentOrder)void refreshCompletionMailStatus(currentOrder);});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&currentOrder)void refreshCompletionMailStatus(currentOrder);});
