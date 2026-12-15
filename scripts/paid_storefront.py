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
    return page


def paid_preview(face):
    return (asset('order-preview.html')
            .replace('__CSS__', asset('paid-receipt.css'))
            .replace('__CARD__', asset('paid-receipt.html'))
            .replace('__LOGIC__', asset('paid-order.js'))
            .replace('__FACE__', face))
