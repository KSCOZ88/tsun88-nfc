#!/usr/bin/env python3
"""Mobile review positioning and provider-independent checkout return recovery."""
from pathlib import Path
import re

p=Path('index.html')
s=p.read_text()
def replace(old,new):
    global s
    if s.count(old)!=1: raise SystemExit('Checkout return anchor changed: '+old[:100])
    s=s.replace(old,new,1)

replace('async function handlePaypalReturn(){',Path('assets/tsun-checkout-return.js').read_text()+'\nasync function handlePaypalReturn(){')

for provider,following in [('Paypal','async function startStripeCheckout('),('Stripe','async function startAirwallexCheckout('),('Airwallex','function openLocalPostPaymentPreview(')]:
    start=s.index('async function handle'+provider+'Return(){')
    end=s.index(following,start)
    block=s[start:end]
    if provider=='Airwallex':
        block=block.replace("if(new URLSearchParams(location.search).has('paypal_return'))return;", "if(new URLSearchParams(location.search).has('paypal_return')||new URLSearchParams(location.search).has('paypal_recover'))return;")
        block=block.replace("const order=orderId?orders.find(o=>o.id===orderId):null;", "const order=await restoreReturnedCheckout(orderId,'airwallex');")
    else:
        block=block.replace("order=orderId?loadOrders().find(o=>o.id===orderId):null;", "order=await restoreReturnedCheckout(orderId,'"+provider.lower()+"');")
    block=re.sub(r"if\(!order\)\{toast\([^\n]+?;return;\}","if(!order)return;",block,count=1)
    block=block.replace("if(result==='cancelled'){", "if(result==='cancelled'&&!order.checkoutServerPaid){")
    # Keep the order-bearing URL until payment succeeds, including after reload.
    block=re.sub(r"(if\(result==='cancelled'&&!order.checkoutServerPaid\)\{\s*)history\.replaceState\(\{\},document\.title,location\.pathname\+location\.hash\);",r"\1scrollReturnedCheckout();",block)
    if provider=='Stripe':
        block=block.replace("const sessionId=params.get('session_id');", "const sessionId=params.get('session_id')||(order.checkoutServerPaid?order.stripeSessionId:null);")
    if provider=='Airwallex':
        block=block.replace("toast('已返回网站，尚未确认付款。请在 Airwallex 后台确认是否扣款。');", "toast(checkoutReturnCopy('Payment was cancelled. Choose a payment method to continue.','已取消付款。你可以重新選擇付款方式。'));")
        block=block.replace("go('checkout');renderPaymentOrder(order);toast((error.message||'核实付款失败')+'。请不要重复付款，联系客服或刷新后再核对。',9000);", "go('checkout');renderPaymentOrder(order);scrollReturnedCheckout();\n    showCheckoutReturnNotice(checkoutReturnCopy('Payment is not confirmed. You can retry, change payment method, or check the status if you have already paid.','尚未確認付款。可重試、更換付款方式；如已扣款，請先查詢付款狀態。'));")
    else:
        block=block.replace("go('checkout');renderPaymentOrder(order);toast(","go('checkout');renderPaymentOrder(order);scrollReturnedCheckout();toast(")
    s=s[:start]+block+s[end:]

replace("||params.get('recover')==='1'||['success','cancelled'].includes(params.get('paypal_return'));", "||params.get('recover')==='1'||params.get('paypal_recover')==='1'||['success','cancelled'].includes(params.get('paypal_return'));")

# Browser Back has no result flag, but must still retain the same payment step.
replace('function handleCheckoutResume(){','async function handleCheckoutResume(){')
replace("  const order=loadOrders().find(o=>o.id===orderId);\n  if(!order){history.replaceState({},document.title,location.pathname);return;}", "  const order=await restoreReturnedCheckout(orderId,'stripe');\n  if(!order)return;")
start=s.index('async function handleCheckoutResume(){')
end=s.index('async function startStripeCheckout(',start)
block=s[start:end].replace('  history.replaceState({},document.title,location.pathname+location.hash);','  scrollReturnedCheckout();')
s=s[:start]+block+s[end:]

# Record the PayPal checkout location before leaving, matching Stripe and wallets.
start=s.index('async function startPaypalCheckout(){')
end=s.index('/* Included in the storefront runtime',start)
block=s[start:end]
block=block.replace('location.assign(result.url);',"history.replaceState({},document.title,'/?paypal_return=cancelled&order_id='+encodeURIComponent(currentOrder.id));location.assign(result.url);")
s=s[:start]+block+s[end:]

for name in ('Paypal','Stripe'):
    start=s.index('async function start'+name+'Checkout(){')
    end=s.index('\n}',start)
    block=s[start:end]
    if block.count('location.assign(result.url);')!=1:
        raise SystemExit(name+' hosted checkout redirect changed')
    s=s[:start]+block.replace('location.assign(result.url);','leaveForHostedCheckout(result.url,button);')+s[end:]

replace("  if(reveal)window.tsunPreviewBark?.playReveal();", "  if(reveal)window.tsunPreviewBark?.playReveal();\n  if(id==='confirm')scrollToTagReveal();")

# Hide the initial Home markup on wallet returns even before the large legacy
# storefront finishes loading. A missing/expired order stays on a payment notice.
early='''<script id="tsun-checkout-return-boot">
(function(){const p=new URLSearchParams(location.search);if(p.has('checkout_token')||p.has('checkout_resume')||p.get('recover')==='1'||p.has('airwallex_return')||p.has('paypal_return')||p.has('paypal_recover')||p.has('stripe_return'))document.documentElement.dataset.checkoutReturn='loading';})();
</script>
<style id="tsun-checkout-return-style">
html[data-checkout-return="loading"] #home,html[data-checkout-return="loading"] #tsunEnterGate{display:none!important}
html[data-checkout-return="loading"] #checkout{display:block!important;min-height:70vh}
html[data-checkout-return="loading"] #checkout>*:not(#checkoutReturnNotice){display:none!important}
html[data-checkout-return="loading"] #checkout:before{content:'Returning to checkout…';display:block;padding:24px;font-size:18px;font-weight:700}
html[data-checkout-return="loading"] #checkout:has(#checkoutReturnNotice):before{display:none}
#checkoutReturnNotice{padding:16px;border-radius:16px;background:#e8f6fc;color:#24495d;font-size:16px;line-height:1.6}
#customize .front-slot-card .front-slot-head{justify-content:flex-start;gap:12px}
#customize .front-slot-card .front-slot-place{font-size:18px;font-weight:900;color:#24495d;line-height:1.3;text-align:left}
@media(max-width:760px){#customize .front-slot-card .front-slot-place{font-size:20px}}
</style>
'''
replace('</head>',early+'</head>')
p.write_text(s)
print('Mobile review and secure checkout returns patched')
