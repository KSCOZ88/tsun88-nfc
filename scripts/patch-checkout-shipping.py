"""Apply the current HKD offer and pre-payment delivery form to the storefront."""
from html import escape
import json
from pathlib import Path
import re

page = Path("index.html")
source = page.read_text(encoding="utf-8")
rates = json.loads(Path("server/shipping-rates.json").read_text(encoding="utf-8"))
price = rates["tagCents"] // 100


def replace(old, new):
    global source
    if source.count(old) != 1:
        raise SystemExit(f"Checkout shipping anchor missing or ambiguous: {old[:140]}")
    source = source.replace(old, new, 1)


replace('<button id="tsunEnterBtn" class="ts-tag-start"',
        f'<p class="ts-home-tag-price" translate="no"><strong>HK${price}</strong></p>\n'
        '      <button id="tsunEnterBtn" class="ts-tag-start"')
checkout_options = '<option value="">選擇國家或地區</option>' + "".join(
    f'<option value="{code}">{escape(rate["zh"])}</option>' for code, rate in rates["destinations"].items()
)
shipping_form = """<section id="checkoutShipment" class="checkout-shipment" hidden aria-labelledby="checkoutShipmentTitle">
  <h3 id="checkoutShipmentTitle">配送資料</h3>
  <p id="checkoutShippingStatus" role="status" aria-live="polite" tabindex="-1" translate="no"></p>
  <fieldset id="checkoutShipmentFields">
    <div class="field"><label for="checkoutShippingDestination">配送國家或地區</label>
      <select id="checkoutShippingDestination" autocomplete="shipping country" required aria-describedby="checkoutShippingDestinationError">OPTIONS</select>
      <p id="checkoutShippingDestinationError" class="checkout-field-error" hidden translate="no"></p></div>
    <div class="field"><label for="checkout-shipName">收件人姓名</label>
      <input id="checkout-shipName" autocomplete="shipping name" required maxlength="120" aria-describedby="checkout-shipNameError">
      <p id="checkout-shipNameError" class="checkout-field-error" hidden translate="no"></p></div>
    <div class="field"><label for="checkout-shipPhone">收件人電話</label>
      <input id="checkout-shipPhone" type="tel" autocomplete="shipping tel" required maxlength="40" aria-describedby="checkout-shipPhoneError">
      <p id="checkout-shipPhoneError" class="checkout-field-error" hidden translate="no"></p></div>
    <div class="field"><label for="checkout-shipAddress">完整收貨地址</label>
      <textarea id="checkout-shipAddress" autocomplete="shipping street-address" rows="2" minlength="8" maxlength="280" required placeholder="街道、門牌、單位" aria-describedby="checkout-shipAddressError"></textarea>
      <p id="checkout-shipAddressError" class="checkout-field-error" hidden translate="no"></p></div>
    <div id="checkoutShippingLocality" hidden>
      <div class="field"><label for="checkout-shippingCity">城市</label><input id="checkout-shippingCity" autocomplete="shipping address-level2" maxlength="100" aria-describedby="checkout-shippingCityError">
        <p id="checkout-shippingCityError" class="checkout-field-error" hidden translate="no"></p></div>
      <div class="field"><label for="checkout-shippingRegion">州／省（如適用）</label><input id="checkout-shippingRegion" autocomplete="shipping address-level1" maxlength="100" aria-describedby="checkout-shippingRegionError">
        <p id="checkout-shippingRegionError" class="checkout-field-error" hidden translate="no"></p></div>
      <div class="field"><label for="checkout-shippingPostalCode">郵遞區號</label><input id="checkout-shippingPostalCode" autocomplete="shipping postal-code" maxlength="24" aria-describedby="checkout-shippingPostalCodeError">
        <p id="checkout-shippingPostalCodeError" class="checkout-field-error" hidden translate="no"></p></div>
    </div>
  </fieldset>
  <button type="button" class="secondary" id="checkoutConfirmShipping">確認配送資料</button>
  <button type="button" class="secondary" id="checkoutEditShipping" hidden>修改配送資料</button>
</section>""".replace("OPTIONS", checkout_options)
checkout_amounts = """
<div id="checkoutDesktopAmounts" hidden>
  <div class="checkout-price-row"><span>商品小計</span><b id="checkoutDesktopSubtotal" translate="no"></b></div>
  <div class="checkout-price-row"><span>運費</span><b id="checkoutDesktopShipping" translate="no">—</b></div>
</div>"""
replace('<div id="mobileCheckoutPricing"></div>', shipping_form+'<div id="mobileCheckoutPricing"></div>'+checkout_amounts)
replace('<div class="checkout-price-row checkout-price-total">', '<div id="priceShippingLine" class="checkout-price-row" hidden><span>運費</span><b id="priceShippingAmount" translate="no">—</b></div><div class="checkout-price-row checkout-price-total">')
replace('<span class="checkout-original">原价 HK$329</span><strong class="checkout-sale">限时 HK$299</strong>',
        f'<span class="checkout-original" hidden></span><strong class="checkout-sale" translate="no">HK${price}</strong>')
replace('<span class="checkout-badge">每枚装饰 HK$3</span>', '<span class="checkout-badge" hidden></span>')
replace('id="priceSaving">已优惠 HK$30', 'id="priceSaving" hidden>')
replace('id="priceGrandTotal">HK$299', f'id="priceGrandTotal">HK${price}')
replace('<p>正反面和 NFC 档案已准备好，完成付款后填写配送资料。</p>', '<p>請先確認收貨地址及運費，再選擇付款方式。</p>')
replace('<p>仅配送香港 · 已含标准运费</p>', '<p>香港標準配送免費。其他目的地按收貨地址計算運費。</p>')
replace('<div><span>配送</span><b>1–3 天</b><small>寄出后预计送达</small></div>',
        '<div><span>配送</span><b>因目的地而異</b><small>寄出後提供送貨資訊</small></div>')
replace('>Pay securely on PayPal. Your total is verified by our server. Return to enter delivery details after payment.</small>',
        '>Pay securely on PayPal. Your total, including shipping, is verified by our server.</small>')
replace('id="airwallexPaymentHelp">Payment opens in another tab. Return here to check payment status and enter delivery details.',
        'id="airwallexPaymentHelp">Payment opens in another tab. Return here to check the payment status.')
replace("付款在新分頁開啟。付款後返回此分頁，檢查付款狀態並填寫配送資料。",
        "付款在新分頁開啟。付款後返回此分頁，檢查付款狀態。")

shipping_runtime = Path("assets/tsun-checkout-shipping.js").read_text(encoding="utf-8")
replace("function renderPaymentOrder(order){", shipping_runtime + "\nfunction renderPaymentOrder(order){\n  syncCheckoutShipping(order);")
replace("  document.getElementById('checkoutFinalTotal').textContent=money(calculateOrderPricing(order.items||[]).total);\n", "")
replace("  const pricing=calculateOrderPricing(order.items||[]);order.pricing=pricing;",
        "  const pricing=calculateOrderPricing(order.items||[],order);order.pricing=pricing;\n  const displayedTotal=showShippingTotals(order,pricing);")
replace("  if(grandTotal)grandTotal.textContent=money(pricing.total);",
        """  if(grandTotal)grandTotal.textContent=displayedTotal;
  const modern=needsCheckoutShipping(order);
  const headline=document.querySelector('#checkoutPricing .checkout-sale');
  if(headline)headline.textContent=money(pricing.promoUnitPrice);
  const original=document.querySelector('#checkoutPricing .checkout-original');
  if(original){original.hidden=modern;original.textContent=paymentRecoveryCopy('原價 ','Regular ')+money(pricing.originalUnitPrice);}
  const badge=document.querySelector('#checkoutPricing .checkout-badge');
  if(badge){badge.hidden=!pricing.billableDecorCount;badge.textContent=paymentRecoveryCopy('配飾每枚 ','Charms ')+money(pricing.decorUnitPrice);}
  if(saving)saving.hidden=modern;""")
replace("function calculateOrderPricing(items){", """function calculateOrderPricing(items,order=currentOrder){
  const modern=needsCheckoutShipping(order);
  const unitPrice=modern?storefrontShipping.tagCents/100:TAG_PROMO_PRICE;
  const originalPrice=modern?unitPrice:TAG_ORIGINAL_PRICE;
  const shipping=(modern?(storefrontShippingRate(order.shippingDestination)?.cents??0):0)/100;""")
replace("basePrice:TAG_PROMO_PRICE,decorCount,billableDecorCount,decorSubtotal,itemTotal:TAG_PROMO_PRICE+decorSubtotal",
        "basePrice:unitPrice,decorCount,billableDecorCount,decorSubtotal,itemTotal:unitPrice+decorSubtotal")
replace("const originalSubtotal=itemCount*TAG_ORIGINAL_PRICE,baseSubtotal=itemCount*TAG_PROMO_PRICE,decorSubtotal=billableDecorCount*DECOR_UNIT_PRICE;",
        "const originalSubtotal=itemCount*originalPrice,baseSubtotal=itemCount*unitPrice,decorSubtotal=billableDecorCount*DECOR_UNIT_PRICE;")
replace("originalUnitPrice:TAG_ORIGINAL_PRICE,promoUnitPrice:TAG_PROMO_PRICE",
        "originalUnitPrice:originalPrice,promoUnitPrice:unitPrice")
replace("total:baseSubtotal+decorSubtotal,details", "shipping,total:baseSubtotal+decorSubtotal+shipping,details")
replace("    ...(existingOrder||{}),\n    id:existingOrder?.id",
        "    ...(existingOrder||{pricingVersion:storefrontShipping.pricingVersion}),\n    id:existingOrder?.id")
replace("    decorations:cloneDecorItems(primary.decorItems),\n    pricing:calculateOrderPricing(items)\n  };",
        "    decorations:cloneDecorItems(primary.decorItems)\n  };\n  order.pricing=calculateOrderPricing(items,order);")
replace(" state.customerEmail=email;\n if(currentOrder){currentOrder.customerEmail=email;updateStoredOrder(currentOrder);}\n return true;",
        " if(!validateShippingBeforePayment(currentOrder))return false;\n state.customerEmail=email;\n if(currentOrder){currentOrder.customerEmail=email;updateStoredOrder(currentOrder);}\n return true;")
replace("  if(shippingForm)shippingForm.hidden=false;if(nfcForm)nfcForm.hidden=false;",
        """  const savedShipping=needsCheckoutShipping(order)&&hasCheckoutShipping(order);
  if(savedShipping){
    for(const key of checkoutAddressFields)state[key]=order[key];
    if(pageSubtitle)pageSubtitle.textContent=paymentRecoveryCopy('已收到付款及配送資料，請完成訂單。','Payment and delivery details received. Please complete your order.');
    const submit=document.getElementById('submitPostPaymentNfc');
    if(submit)submit.textContent=paymentRecoveryCopy('完成訂單','Complete order');
  }
  if(shippingForm)shippingForm.hidden=savedShipping;if(nfcForm)nfcForm.hidden=false;""")
replace("  if(!currentOrder||!['已付款','资料已完善'].includes(currentOrder.status))return;\n  if(nfcProfileMissing",
        """  if(!currentOrder||!['已付款','资料已完善'].includes(currentOrder.status))return;
  if(needsCheckoutShipping(currentOrder)){
    for(const key of checkoutAddressFields)state[key]=currentOrder[key];
  }
  if(nfcProfileMissing""")
if 'function openPaymentSuccess()' in source:
    replace("function openPaymentSuccess(){",
            """function openPaymentSuccess(){
  const ready=needsCheckoutShipping(currentOrder)&&hasCheckoutShipping(currentOrder);
  const action=document.getElementById('paymentSuccessContinue');
  if(action)action.textContent=ready?paymentRecoveryCopy('繼續完成訂單','Continue to your order'):paymentRecoveryCopy('填寫快遞資料','Enter delivery details');
  const copy=document.querySelector('#paymentSuccessModal .payment-success-card p');
  if(copy&&ready)copy.textContent=paymentRecoveryCopy('已收到付款及配送資料。','Payment and delivery details received.');""")

replace('/assets/tsun-payment-method-choice.js?v=5','/assets/tsun-payment-method-choice.js?v=9')
translations = {
 "尚未確認付款。請返回開始付款時使用的瀏覽器開啟此訂單，或重新整理再試。": "Your payment has not been confirmed. Open this order in the browser where you started checkout, or reload to retry.",
 "配送資料": "Delivery details", "配送國家或地區": "Delivery country or region",
 "選擇國家或地區": "Select a country or region", "收件人姓名": "Recipient name",
 "收件人電話": "Recipient phone", "完整收貨地址": "Full delivery address",
 "街道、門牌、單位": "Street, house number and unit", "城市": "City", "州／省（如適用）": "State or province (where applicable)", "郵遞區號": "Postcode",
 "確認配送資料": "Confirm delivery details", "修改配送資料": "Edit delivery details",
 "運費": "Shipping", "商品小計": "Items subtotal", "請先確認收貨地址及運費，再選擇付款方式。": "Confirm your delivery address and shipping before choosing how to pay.",
 "香港標準配送免費。其他目的地按收貨地址計算運費。": "Standard Hong Kong delivery is free. Shipping to other destinations is calculated by address.",
 "因目的地而異": "Varies by destination", "寄出後提供送貨資訊": "Delivery details follow dispatch."
}
locale = re.search(r'(<script type="application/json" id="tsun-locale-data">)(.*?)(</script>)',source,re.S)
data = json.loads(locale[2])
data["en"].update(translations)
data["zh"].update({key:key for key in translations})
replace(locale[0],locale[1]+json.dumps(data,ensure_ascii=False,separators=(",",":")).replace("<","\\u003c")+locale[3])
head = """<style>
.ts-home-tag-price{margin:6px 0 0;color:#203f4d;font-size:clamp(17px,2vw,24px);line-height:1.2}
.checkout-shipment{padding:16px;margin-bottom:16px;border:1px solid #d4e4e9;border-radius:14px;background:#f5fafb}
.checkout-shipment h3{margin:0 0 12px}
#checkoutShipmentFields{min-width:0;border:0;padding:0;margin:0}
#checkoutShipmentFields .field{min-width:0;scroll-margin-top:120px}
#checkoutShipmentFields select,#checkoutShipmentFields input,#checkoutShipmentFields textarea{width:100%;min-width:0;box-sizing:border-box;font-size:16px}
#checkoutShipmentFields select{min-height:44px;padding:10px 12px;border:1px solid #91a8b2;border-radius:10px;background:#fff;color:#203f4d}
#checkoutShipmentFields .checkout-field-invalid input,#checkoutShipmentFields .checkout-field-invalid textarea,#checkoutShipmentFields .checkout-field-invalid select{border:2px solid #b91c1c!important;background:#fff1f2!important;box-shadow:0 0 0 2px rgba(185,28,28,.12)!important}
#checkoutShipmentFields [aria-invalid="true"]:focus{outline:3px solid #fda4af;outline-offset:2px}
#checkoutShipmentFields .checkout-field-error{margin:7px 0 0;color:#a10f20;font-size:14px;line-height:1.5;font-weight:700;overflow-wrap:anywhere}
#checkoutShipmentFields .checkout-field-error[hidden],#checkoutShippingLocality[hidden]{display:none!important}
#checkoutShipmentFields:disabled{opacity:.86}
#checkoutDesktopAmounts{padding:0 0 8px}
@media(max-width:760px){#checkoutDesktopAmounts{display:none!important}}
#checkoutShippingStatus{margin:8px 0;color:#355664;font-size:14px}
#checkoutShippingStatus.checkout-shipping-error{padding:12px;border:1px solid #ef9a9a;border-left:5px solid #b91c1c;border-radius:8px;background:#fff1f2;color:#991b1b;font-weight:700;line-height:1.5}
#checkoutShippingStatus.checkout-shipping-confirmed{color:#166534;font-weight:700}
#checkoutShipment[hidden],#priceShippingLine[hidden],#checkoutShipment button[hidden],#checkoutPricing [hidden]{display:none!important}
</style>"""
replace("</head>",'<script type="application/json" id="tsun-shipping-rates">'+json.dumps(rates,ensure_ascii=False)+'</script>'+head+"</head>")
page.write_text(source,encoding="utf-8")
print("Added HKD storefront price and address-based checkout shipping.")
