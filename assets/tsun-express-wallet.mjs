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
export function mountWallet(stripe,session,method,host,callbacks){
 const checkout=stripe.initCheckout({clientSecret:session.clientSecret});
 const element=checkout.createExpressCheckoutElement({buttonHeight:48,paymentMethods:{
  applePay:method==='applePay'?'always':'never',googlePay:method==='googlePay'?'always':'never',
  link:'never',amazonPay:'never',paypal:'never',klarna:'never'
 }});
 let active=true,confirming=false,actions,eligible=false;
 const timer=setTimeout(()=>{if(active)callbacks.unavailable();},45000);
 function ready(){
  if(active&&eligible&&actions){clearTimeout(timer);callbacks.ready();}
 }
 element.on('ready',event=>{
  if(!active)return;
  eligible=Boolean(event.availablePaymentMethods?.[method]);
  if(eligible)ready();else callbacks.unavailable('unavailable');
 });
 element.on('loaderror',()=>{if(active)callbacks.unavailable();});
 element.on('confirm',async event=>{
  if(!active||!actions||!callbacks.current()||event.expressPaymentType!==(method==='applePay'?'apple_pay':'google_pay')){event.paymentFailed();return;}
  if(confirming)return;
  confirming=true;callbacks.busy(true);
  try{
   const result=await actions.confirm({expressCheckoutConfirmEvent:event,redirect:'if_required',returnUrl:session.returnUrl});
   if(result.type==='success'){callbacks.verify(session.returnUrl);return;}
   event.paymentFailed();
   callbacks.error(result.error?.message);
  }catch{
   // The provider may have accepted the payment before the connection broke.
   callbacks.verify(session.returnUrl);return;
  }finally{
   confirming=false;
   if(active)callbacks.busy(false);
  }
 });
 element.mount(host);
 checkout.loadActions().then(result=>{
  if(!active)return;
  if(result.type!=='success'){callbacks.unavailable();return;}
  actions=result.actions;ready();
 }).catch(()=>{if(active)callbacks.unavailable();});
 return ()=>{active=false;clearTimeout(timer);element.destroy();};
}
