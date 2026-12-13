/* Included in the storefront runtime by patch-checkout-return.py. */
// A browser can restore the same document, including the disabled launch
// button, when the customer comes back from hosted checkout.
let hostedCheckoutButton=null;
function leaveForHostedCheckout(url,button){
 hostedCheckoutButton=button;
 try{location.assign(url);}catch(error){hostedCheckoutButton=null;throw error;}
}
function releaseHostedCheckout(){
 if(!hostedCheckoutButton)return;
 hostedCheckoutButton.disabled=false;
 hostedCheckoutButton=null;
 if(currentOrder)renderPaymentOrder(currentOrder);
}
window.addEventListener('pageshow',releaseHostedCheckout);
window.addEventListener('popstate',releaseHostedCheckout);
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='visible')releaseHostedCheckout();
});

function checkoutReturnCopy(en,zh){return window.TsunI18n?.locale==='zh-Hant'?zh:en;}
function showCheckoutReturnNotice(message,blocked=false){
 const checkout=document.getElementById('checkout');
 let notice=document.getElementById('checkoutReturnNotice');
 if(!notice){notice=document.createElement('p');notice.id='checkoutReturnNotice';notice.setAttribute('role','status');checkout.prepend(notice);}
 notice.textContent=message;notice.hidden=!message;
 document.documentElement.dataset.checkoutReturn=blocked?'loading':'ready';
}
function scrollReturnedCheckout(){
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(!document.getElementById('checkout')?.classList.contains('active'))return;
  const target=document.getElementById('tsunSpecificPaymentMethods')||document.getElementById('checkoutReturnNotice');
  const header=document.querySelector('header.topbar')?.getBoundingClientRect().bottom||0;
  if(target)window.scrollTo({top:Math.max(0,scrollY+target.getBoundingClientRect().top-header-12),behavior:'instant'});
 }));
}
function mergeRetiredStripeCheckout(order,recovered){
 // Only a signed recovery response may restore a cancelled Stripe identity.
 // Keep local designs/photos and never replace an active or paid checkout.
 if(order.paymentStatus==='paid'||recovered?.checkoutServerPaid||order.id!==recovered?.id||
  String(order.customerEmail||'').toLowerCase()!==String(recovered.customerEmail||'').toLowerCase()||
  recovered.stripeSessionRetired!==true||!/^cs_live_[A-Za-z0-9_]+$/.test(recovered.stripeSessionId||'')||
  (order.stripeSessionId&&!order.stripeSessionRetired))return order;
 order.stripeSessionId=recovered.stripeSessionId;
 order.stripeSessionEmail=recovered.stripeSessionEmail;
 order.stripeSessionRetired=true;order.stripeCheckoutPending=false;
 return order;
}
async function restoreReturnedCheckout(orderId,provider){
 // A wallet can return in a different browser. Restore by a signed, expiring
 // capability, never by the predictable order number alone.
 go('checkout');
 showCheckoutReturnNotice(checkoutReturnCopy('Returning to your payment options…','正在返回此訂單的付款選項…'),true);
 let order=loadOrders().find(item=>item.id===orderId);
 const token=new URLSearchParams(location.search).get('checkout_token');
 if(token){
  try{
   const response=await fetch('/api/create-checkout-session?action=resumeCheckout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({orderId,provider,token}),signal:AbortSignal.timeout(12000)});
   const result=await response.json();
   if(!response.ok||result.order?.id!==orderId)throw Error('Checkout recovery failed');
   order=order?mergeRetiredStripeCheckout(order,result.order):result.order;
   updateStoredOrder(order);
  }catch{}
 }
 if(!order){
  // Use the storefront translation table so this notice follows language changes too.
  showCheckoutReturnNotice('尚未確認付款。請返回開始付款時使用的瀏覽器開啟此訂單，或重新整理再試。',true);
  // The payment panel is hidden when the returning browser has no order.
  const help=document.getElementById('tsunPaymentHelp')?.cloneNode(true);
  if(help){
   help.removeAttribute('id');
   document.getElementById('checkoutReturnNotice').append(help);
  }
  window.scrollTo({top:0,behavior:'instant'});
  return null;
 }
 if(order.customerEmail){state.customerEmail=order.customerEmail;document.getElementById('customerEmail').value=order.customerEmail;}
 showCheckoutReturnNotice(checkoutReturnCopy('You’re back at payment. Continue or choose another payment method.','已返回付款頁。你可以繼續付款或更換付款方式。'));
 scrollReturnedCheckout();
 return order;
}

function scrollToTagReveal(){
 if(!matchMedia('(max-width:760px)').matches)return;
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(!document.getElementById('confirm')?.classList.contains('active'))return;
  const card=document.getElementById('tagFinale');
  const header=document.querySelector('header.topbar')?.getBoundingClientRect().bottom||0;
  if(card)window.scrollTo({top:Math.max(0,scrollY+card.getBoundingClientRect().top-header-12),behavior:'instant'});
 }));
}
