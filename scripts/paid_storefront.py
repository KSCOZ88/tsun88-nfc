"""Install automatic completion after the storefront's provider patches."""
from pathlib import Path
import re


def asset(name):
    return Path(__file__).with_name(name).read_text(encoding='utf-8')


def install_paid_order(page, replace_once):
    def replace(old, new):
        nonlocal page
        page = replace_once(page, old, new)

    def sub(pattern, replacement, expected):
        nonlocal page
        page, n = re.subn(pattern, lambda m: replacement, page)
        if n != expected:
            raise SystemExit(f'Paid-order build expected {expected} anchors, found {n}: {pattern[:60]}')

    replace('</head>', '<style>'+asset('paid-receipt.css')+'</style></head>')
    section = '<section id="orderSuccess" class="page">'
    replace(section, section+asset('paid-receipt.html'))
    # Replace the entire two-step interstitial. Do not touch payment verification,
    # decline/cancellation handling or explicit edits by an already-paid customer.
    sub(r'function openPaymentSuccess\(\)\{[\s\S]*?function continueAfterPayment\(\)[^\n]*',
        asset('paid-order.js')+'\n'+asset('paid-storefront.js'), 1)
    sub(r'<div class="payment-success-modal" id="paymentSuccessModal"[^\n]*', '', 1)
    sub(r"  const paymentSuccessContinue=document.getElementById\('paymentSuccessContinue'\)[^\n]*", '', 1)
    sub(r"preparePaidOrderScreen\(order\);if\(!state.nfcProfile.breed\)syncNfcBreedFromSelection\(\);go\('orderSuccess'\);\s+"
        r"history.replaceState\(\{\},document.title,location.pathname\+location.hash\);openPaymentSuccess\(\);\s*"
        r"(?:if\(!order.isDemo\))?startPaymentEmail\(order\);", 'showPaidOrder(order,true);', 3)
    # The same verified order can return via Back, app switching, or refresh.
    sub(r"  if\(order.status==='资料已完善'&&order.paymentStatus==='paid'&&order.airwallexOrderToken&&order.cloudProfile\)\{[\s\S]*?\n  \}\n"
        r"  if\(order.status==='已付款'&&order.paymentStatus==='paid'&&order.airwallexOrderToken\)[^\n]*",
        "  if(order.paymentStatus==='paid'&&order.airwallexOrderToken){showPaidOrder(order);return;}", 1)
    sub(r"preparePaidOrderScreen\(order\);go\('orderSuccess'\);(?:history.replaceState\(\{\},document.title,location.pathname\+location.hash\);)?return;",
        "showPaidOrder(order);return;", 2)
    replace("if(order.paymentStatus==='paid'){history.replaceState({},document.title,location.pathname);return;}", '')
    replace("  go('checkout');renderPaymentOrder(order);\n  scrollReturnedCheckout();\n}\nasync function startStripeCheckout()",
            "  if(paidIdentity(order)){showPaidOrder(order);return;}\n  go('checkout');renderPaymentOrder(order);\n  scrollReturnedCheckout();\n}\nasync function startStripeCheckout()")
    replace("function preparePaidOrderScreen(order){", """function preparePaidOrderScreen(order){
  paidCard.hidden=true;paidPage.classList.remove('pr-active');""")
    replace("const savedShipping=needsCheckoutShipping(order)&&hasCheckoutShipping(order);",
            "const savedShipping=paidShippingReady(order);")
    replace("if(needsCheckoutShipping(currentOrder)){\n    for(const key of checkoutAddressFields)state[key]=currentOrder[key];",
            "if(paidShippingReady(currentOrder)){\n    for(const key of checkoutAddressFields)state[key]=currentOrder[key];")
    # A full private-browsing store must never turn a successful charge into a
    # 'payment failed' page. Keep the in-memory order available for submission.
    replace('  if(index>=0)list[index]=order;else list.unshift(order);\n  saveOrders(list);\n}\nconst WECHAT_PAYMENT_CODE=',
            '''  if(index>=0)restorePaidProgress(order,list[index]);
  if(index>=0)list[index]=order;else list.unshift(order);
  if(order.paymentStatus==='paid'){
    try{saveOrders(list);}catch{ return false; }
    return true;
  }
  saveOrders(list);
}
const WECHAT_PAYMENT_CODE=''')
    replace("fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:stage,",
            "fetch(endpoint,{method:'POST',signal:AbortSignal.timeout(45000),headers:{'Content-Type':'application/json'},body:JSON.stringify({type:stage,")
    replace("'/rest/v1/rpc/create_locked_pet_profile',{method:'POST',headers:",
            "'/rest/v1/rpc/create_locked_pet_profile',{method:'POST',signal:AbortSignal.timeout(45000),headers:")
    replace('function createOrderFromState(existingOrder=null){', """// Keep the familiar date prefix. 12 independent base-32 characters give
// 60 random bits even for simultaneous purchases on different devices.
function freshTagOrderId(now,orders){
  const prefix='TS'+now.getFullYear()+String(now.getMonth()+1).padStart(2,'0')+String(now.getDate()).padStart(2,'0')+'-';
  const chars='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  for(let n=0;n<8;n++){
    const bytes=crypto.getRandomValues(new Uint8Array(12));
    const id=prefix+Array.from(bytes,b=>chars[b&31]).join('');
    if(!orders.some(order=>order.id===id))return id;
  }
  throw new Error('Could not allocate a new order number');
}
function createOrderFromState(existingOrder=null){""")
    replace("    id:existingOrder?.id||('TS'+now.getFullYear()+String(now.getMonth()+1).padStart(2,'0')+String(now.getDate()).padStart(2,'0')+'-'+String(Date.now()).slice(-6)),", "    id:existingOrder?.id||freshTagOrderId(now,loadOrders()),")
    return install_checkout_navigation(page, replace_once)


def install_checkout_navigation(page, replace_once):
    """Keep the home controller mounted and scope payment callbacks to their checkout."""
    def replace(old, new):
        nonlocal page
        page = replace_once(page, old, new)

    # Closing the gate keeps its owner menu, language selector and home handler
    # available to both the receipt and an unsuccessful return from the bank.
    replace("""  if(MERCHANT_ORDER_MODE||PROFILE_PREVIEW_MODE||shouldResumeAirwallexOrder()||RESUME_STRIPE_ON_STARTUP){
    document.getElementById('tsunEnterGate')?.remove();
  }""", """  const gate=document.getElementById('tsunEnterGate');
  if(MERCHANT_ORDER_MODE||PROFILE_PREVIEW_MODE)gate?.remove();
  else if(gate&&(RESUME_AIRWALLEX_ON_STARTUP||RESUME_STRIPE_ON_STARTUP))gate.hidden=true;""")
    replace(" document.getElementById('tsunEnterGate')?.remove();\n const order=await restoreReturnedCheckout(params.get('order_id'),'paypal');",
            " const order=await restoreReturnedCheckout(params.get('order_id'),'paypal');")
    replace("  document.getElementById('tsunEnterGate')?.remove();\n  const orderId=params.get('order_id'),order=await restoreReturnedCheckout(orderId,'stripe');",
            "  const attempt=++stripeReturnAttempt;\n  const orderId=params.get('order_id'),order=await restoreReturnedCheckout(orderId,'stripe');")
    replace("  const enterGate=document.getElementById('tsunEnterGate');if(enterGate)enterGate.remove();\n", "")
    replace("  if (directTagDesign) {\n    close();",
            "  if (directTagDesign || RESUME_AIRWALLEX_ON_STARTUP || RESUME_STRIPE_ON_STARTUP) {\n    close();")
    replace("function resetHomeCustomization(){", """function resetHomeCustomization(){
  delete document.documentElement.dataset.checkoutReturn;
  document.getElementById('checkoutReturnNotice')?.remove();""")

    # resetHomeCustomization already invalidates outstanding callbacks on Home.
    # Also invalidate on e.g. Back to the designer, even if the order is reused.
    replace("function go(id){", """function go(id){
  if(id!=='home'&&id!=='checkout'&&document.getElementById('checkout')?.classList.contains('active'))stripeReturnAttempt++;""")
    replace("async function restoreReturnedCheckout(orderId,provider){", """async function restoreReturnedCheckout(orderId,provider){
 const attempt=stripeReturnAttempt;""")
    replace("   if(!response.ok||result.order?.id!==orderId)throw Error('Checkout recovery failed');",
            "   if(attempt!==stripeReturnAttempt)return null;\n   if(!response.ok||result.order?.id!==orderId)throw Error('Checkout recovery failed');")
    replace(" if(!order){\n  // Use the storefront translation table",
            " if(attempt!==stripeReturnAttempt)return null;\n if(!order){\n  // Use the storefront translation table")
    replace("  if(order.paymentStatus==='paid'&&order.stripeOrderToken){showPaidOrder(order);return;}",
            """  if(order.paymentStatus==='paid'&&order.stripeOrderToken){showPaidOrder(order);return;}
  const retired=order.stripeSessionRetired;
  const stillHere=()=>attempt===stripeReturnAttempt && currentOrder===order &&
    order.stripeSessionId===sessionId && order.stripeSessionRetired===retired && order.paymentStatus!=='paid' &&
    document.getElementById('checkout')?.classList.contains('active');""")
    # The confirmation endpoint always queues a verified payment server-side.
    # Don't let its late result replace another session or reopen an old screen.
    replace("    order.status='已付款';order.paymentStatus='paid';order.payMethod='Stripe';order.stripeOrderToken=confirmation.orderToken;",
            """    if(!stillHere())return;
    order.status='已付款';order.paymentStatus='paid';order.payMethod='Stripe';order.stripeOrderToken=confirmation.orderToken;""")
    replace("    updateStoredOrder(order);currentOrder=order;showPaidOrder(order,true);\n  }catch(error){go('checkout');renderPaymentOrder(order);scrollReturnedCheckout();",
            """    updateStoredOrder(order);showPaidOrder(order,true);
  }catch(error){
    if(!stillHere())return;
    go('checkout');renderPaymentOrder(order);scrollReturnedCheckout();""")
    return page


def paid_preview(face):
    return (asset('order-preview.html')
            .replace('__CSS__', asset('paid-receipt.css'))
            .replace('__CARD__', asset('paid-receipt.html'))
            .replace('__LOGIC__', asset('paid-order.js'))
            .replace('__FACE__', face))
