let sdkPromise;
let configPromise;
async function getKey(){
 const config=await fetch('/api/create-checkout-session?action=walletConfig',{cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!config.ok)throw new Error('Wallet configuration unavailable');
 const {publishableKey}=await config.json();
 return publishableKey;
}
export async function preloadWallet(){
 if(!configPromise)configPromise=getKey().catch(error=>{configPromise=null;throw error;});
 const publishableKey=await configPromise;
 if(!publishableKey)return null;
 if(!sdkPromise){
  sdkPromise=new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   const failed=()=>{clearTimeout(timer);script.remove();reject(new Error('Wallet library unavailable'));};
   const timer=setTimeout(failed,35000);
   script.src='https://js.stripe.com/clover/stripe.js';
   script.onload=()=>{clearTimeout(timer);resolve(window.Stripe);};
   script.onerror=failed;
   document.head.append(script);
  }).catch(error=>{sdkPromise=null;throw error;});
 }
 const Stripe=await sdkPromise;
 return {Stripe,publishableKey};
}
export async function walletStripe(locale){
 const sdk=await preloadWallet();
 return sdk?sdk.Stripe(sdk.publishableKey,{locale}):null;
}
// Both forms use the existing Checkout Session and signed return. Never confirm
// a separate PaymentIntent or treat the client-side result as a paid order.
function mountCheckout(stripe,session,method,host,callbacks){
 const checkout=stripe.initCheckout({clientSecret:session.clientSecret});
 const card=method==='card';
 const element=card?checkout.createPaymentElement({
  wallets:{applePay:'never',googlePay:'never',link:'never'},
  layout:{type:'accordion',defaultCollapsed:false,radios:false}
 }):checkout.createExpressCheckoutElement({buttonHeight:48,paymentMethods:{
  applePay:method==='applePay'?'always':'never',googlePay:method==='googlePay'?'always':'never',
  link:'never',amazonPay:'never',paypal:'never',klarna:'never'
 }});
 let active=true,confirming=false,verifying=false,actions,eligible=false,totalReady=false,failed=false;
 const timer=setTimeout(()=>unavailable(),45000);
 function unavailable(reason){
  if(!active||confirming||verifying||failed)return;
  failed=true;clearTimeout(timer);callbacks.unavailable(reason);
 }
 function renderTotal(value){
  if(!active||failed)return;
  // Reading and displaying the SDK's formatted total is required by Clover.
  // Compare the underlying amount too, before enabling a payment control.
  const total=value.total.total;
  const amount=total.amount;
  if(typeof amount!=='string'||!amount||value.currency.toLowerCase()!=='hkd'||
    total.minorUnitsAmount!==session.totalCents){unavailable();return;}
  callbacks.total(amount);totalReady=true;
 }
 function ready(){
  if(active&&!failed&&eligible&&actions&&totalReady){clearTimeout(timer);callbacks.ready();}
 }
 element.on('ready',event=>{
  if(!active)return;
  eligible=card||Boolean(event.availablePaymentMethods?.[method]);
  if(eligible)ready();else unavailable('unavailable');
 });
 element.on('loaderror',()=>unavailable());
 async function confirm(event){
  if(confirming||verifying)return;
  if(!active||failed||!actions||!eligible||!totalReady||!callbacks.current()||
    (!card&&event?.expressPaymentType!==(method==='applePay'?'apple_pay':'google_pay'))){event?.paymentFailed();return;}
  confirming=true;callbacks.busy(true);
  try{
   const result=await actions.confirm({...(card?{}:{expressCheckoutConfirmEvent:event}),redirect:'if_required',returnUrl:session.returnUrl});
   if(result.type==='success'){verifying=true;callbacks.verify(session.returnUrl);return;}
   event?.paymentFailed();
   callbacks.error(result.error?.message);
  }catch{
   // The provider may have accepted the payment before the connection broke.
   verifying=true;callbacks.verify(session.returnUrl);
  }finally{
   confirming=false;
   if(active&&!verifying)callbacks.busy(false);
  }
 }
 if(!card){
  element.on('confirm',confirm);
  // Some browsers also emit cancel after confirmation. Do not unlock an
  // in-flight charge, cancel an order, or create a replacement session here.
  element.on('cancel',()=>{if(active&&!confirming&&!verifying)callbacks.cancel?.();});
 }
 element.mount(host);
 checkout.loadActions().then(result=>{
  if(!active)return;
  if(result.type!=='success'){unavailable();return;}
  actions=result.actions;
  renderTotal(actions.getSession());
  checkout.on('change',value=>{renderTotal(value);ready();});
  ready();
 }).catch(()=>unavailable());
 const destroy=()=>{active=false;clearTimeout(timer);element.destroy();};
 destroy.confirm=()=>confirm();
 return destroy;
}
export function mountWallet(stripe,session,method,host,callbacks){
 return mountCheckout(stripe,session,method,host,callbacks);
}
export function mountCard(stripe,session,host,callbacks){
 return mountCheckout(stripe,session,'card',host,callbacks);
}
