#!/usr/bin/env python3
"""Payment recovery and notification controls; run after the legacy patches."""
from pathlib import Path
import re

path=Path('index.html')
html=path.read_text()
runtime=Path('assets/tsun-payment-recovery.js').read_text()
marker='/* Included in the storefront runtime by patch-payment-recovery.py. */'
if marker in html:
    raise SystemExit('Payment recovery requires a clean source build')

for name in ['validateCustomerEmail','startPaypalCheckout','handlePaypalReturn','openPaymentSuccess','sendCompletedOrderEmail']:
    pattern=re.compile(r'^(?:async )?function '+name+r'\([^\n]*\)\{\n.*?^\}',re.M|re.S)
    replacements=list(pattern.finditer(runtime))
    matches=list(pattern.finditer(html))
    if len(replacements)!=1 or len(matches)!=1:
        raise SystemExit('Payment recovery function changed: '+name)
    replacement=replacements[0].group()
    html=pattern.sub(lambda _:replacement,html,count=1)
    runtime=pattern.sub('',runtime,count=1)

def once(old,new):
    global html
    if html.count(old)!=1: raise SystemExit('Payment recovery anchor changed: '+old[:100])
    html=html.replace(old,new,1)

once('function validateCustomerEmail(){',runtime+'\nfunction validateCustomerEmail(){')
once("email.addEventListener('input',()=>{state.customerEmail=email.value.trim();if(currentOrder){currentOrder.customerEmail=state.customerEmail;updateStoredOrder(currentOrder);}});",
     "email.addEventListener('input',()=>handlePaymentEmailInput(email));")
# The hidden legacy status button must never call the capture return path.
once("paypalRecover.addEventListener('click',()=>{if(currentOrder?.paypalOrderId)location.href='/?paypal_recover=1&order_id='+encodeURIComponent(currentOrder.id);});",
     "paypalRecover.addEventListener('click',()=>{if(currentOrder?.paypalOrderId)checkPaypalPayment(currentOrder).catch(error=>toast(error.message,9000));});")
once("rememberCheckoutLanguage(currentOrder);currentOrder.customerEmail=state.customerEmail;currentOrder.payMethod='Airwallex';",
     "rememberPaymentBinding(currentOrder,'airwallex');rememberCheckoutLanguage(currentOrder);currentOrder.customerEmail=state.customerEmail;currentOrder.payMethod='Airwallex';")
once("function setPostPaymentCompletion(completed){", "function setPostPaymentCompletion(completed){\n  renderCompletionMailStatus(currentOrder);\n  if(completed)void refreshCompletionMailStatus(currentOrder);")
once("toast(delivery.demo?'快递信息和宠物档案已保存。':delivery.customerSent&&delivery.merchantSent?'订单资料及档案邮件已发送。':'资料已保存，邮件通知需要重试。');",
     "renderCompletionMailStatus(currentOrder);toast(delivery.demo?paymentRecoveryCopy('資料已保存。','Details saved.'):delivery.customerSent&&delivery.merchantSent?paymentRecoveryCopy('訂單通知已發送。','Order notifications sent.'):delivery.queued||delivery.pending?paymentRecoveryCopy('訂單資料已保存，通知正在後台處理。','Order details saved. Notifications are being processed.'):paymentRecoveryCopy('寵物檔案已保存，請點「重試通知」完成訂單通知。','Pet profile saved. Choose Retry notifications to complete your order notification.'));")
path.write_text(html)
print('Safe payment recovery and notification retry controls patched')
