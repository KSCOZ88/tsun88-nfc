/* Inlined after the storefront order state by the checkout shipping patch. */
const storefrontShipping=JSON.parse(document.getElementById('tsun-shipping-rates').textContent);
const checkoutAddressFields=['shipName','shipPhone','shipAddress'];
const checkoutLocalityFields=['shippingCity','shippingRegion','shippingPostalCode'];
const shipmentBox=document.getElementById('checkoutShipment');
const shipmentFields=document.getElementById('checkoutShipmentFields');
const shipmentCountry=document.getElementById('checkoutShippingDestination');
const shipmentConfirm=document.getElementById('checkoutConfirmShipping');
const shipmentEdit=document.getElementById('checkoutEditShipping');
const shipmentStatus=document.getElementById('checkoutShippingStatus');
const shipmentInputs=Object.fromEntries([...checkoutAddressFields,...checkoutLocalityFields].map(key=>[key,document.getElementById('checkout-'+key)]));
let shipmentDraftId=null;

function needsCheckoutShipping(order){
  return order?.pricingVersion===storefrontShipping.pricingVersion;
}

function storefrontShippingRate(country){
  return Object.hasOwn(storefrontShipping.destinations,country)?storefrontShipping.destinations[country]:null;
}

function hasCheckoutShipping(order){
  return !needsCheckoutShipping(order)||(
    Number.isSafeInteger(storefrontShippingRate(order.shippingDestination)?.cents)&&
    checkoutAddressFields.every(key=>Boolean(order[key]))
  );
}

function syncCheckoutShipping(order){
  if(!shipmentBox)return;
  const needed=needsCheckoutShipping(order);
  shipmentBox.hidden=!needed;
  if(!needed)return;
  const confirmed=hasCheckoutShipping(order);
  if(shipmentDraftId!==order.id||confirmed){
    shipmentDraftId=order.id;
    shipmentCountry.value=order.shippingDestination||'';
    for(const key of checkoutAddressFields)shipmentInputs[key].value=order[key]||'';
    if(confirmed)shipmentInputs.shipAddress.value=order.shippingStreet;
    for(const key of checkoutLocalityFields)shipmentInputs[key].value=order[key]||'';
  }
  const zh=TsunI18n.locale==='zh-Hant';
  for(const option of shipmentCountry.options){
    const rate=storefrontShippingRate(option.value);
    if(rate)option.textContent=zh?rate.zh:rate.en;
  }
  const rate=storefrontShippingRate(shipmentCountry.value);
  const quoted=Number.isSafeInteger(rate?.cents);
  const local=Boolean(rate&&shipmentCountry.value!=='HK'&&quoted);
  document.getElementById('checkoutShippingLocality').hidden=!local;
  shipmentInputs.shippingCity.required=local;
  shipmentInputs.shippingPostalCode.required=local;
  shipmentInputs.shippingRegion.required=local&&['US','CA','AU'].includes(shipmentCountry.value);
  shipmentFields.disabled=confirmed;
  shipmentConfirm.hidden=confirmed;
  shipmentConfirm.disabled=!quoted;
  const locked=Boolean(order.shippingPaymentStarted||order.stripeSessionId||order.paypalOrderId||order.airwallexSessionId);
  shipmentEdit.hidden=!confirmed||locked;
  if(confirmed){
    shipmentStatus.textContent=locked
      ? paymentRecoveryCopy('配送資料已鎖定到此付款。', 'This payment is linked to the confirmed delivery address.')
      : paymentRecoveryCopy('已確認配送資料，可以繼續付款。','Delivery details confirmed. You can now pay.');
  }else if(rate&&!quoted){
    shipmentStatus.textContent=paymentRecoveryCopy('此目的地暫需聯絡客服確認運費。','Contact us for a shipping quote to this destination.');
  }else{
    shipmentStatus.textContent=paymentRecoveryCopy('確認完整地址後即可付款。','Confirm your full address before payment.');
  }
}

function showShippingTotals(order,pricing){
  const modern=needsCheckoutShipping(order);
  const checkoutActive=document.getElementById('checkout').classList.contains('active');
  const quoted=modern&&(checkoutActive||hasCheckoutShipping(order));
  const rate=quoted?storefrontShippingRate(order.shippingDestination||(checkoutActive?shipmentCountry.value:'')):null;
  const shipping=Number.isSafeInteger(rate?.cents)?rate.cents/100:null;
  const pending=modern&&shipping===null;
  const line=document.getElementById('priceShippingLine');
  const definitive=document.getElementById('checkoutFinalTotal');
  line.hidden=!modern;
  const postage=shipping===null?'—':shipping===0?paymentRecoveryCopy('免費','Free'):money(shipping);
  const subtotal=pricing.baseSubtotal+pricing.decorSubtotal;
  document.getElementById('priceShippingAmount').textContent=postage;
  document.getElementById('checkoutDesktopAmounts').hidden=!modern;
  document.getElementById('checkoutDesktopSubtotal').textContent=money(subtotal);
  document.getElementById('checkoutDesktopShipping').textContent=postage;
  const total=money(subtotal+(shipping??0));
  definitive.textContent=pending?'—':total;
  return pending&&checkoutActive?'—':total;
}

shipmentCountry.addEventListener('change',()=>{if(currentOrder)renderPaymentOrder(currentOrder);});
shipmentConfirm.addEventListener('click',()=>{
  const order=currentOrder;
  const rate=storefrontShippingRate(shipmentCountry.value);
  if(!needsCheckoutShipping(order)||!Number.isSafeInteger(rate?.cents)||hasCheckoutShipping(order))return;
  for(const field of Object.values(shipmentInputs)){
    if(!field.reportValidity())return;
  }
  const name=shipmentInputs.shipName.value.trim();
  const phone=shipmentInputs.shipPhone.value.trim();
  const address=shipmentInputs.shipAddress.value.trim();
  if(!name||phone.replace(/\D/g,'').length<7||address.length<8){
    shipmentStatus.textContent=paymentRecoveryCopy('請填寫收件人、有效電話及完整地址。','Enter a recipient, valid phone number, and full address.');
    (!name?shipmentInputs.shipName:phone.replace(/\D/g,'').length<7?shipmentInputs.shipPhone:shipmentInputs.shipAddress).focus();
    return;
  }
  const country=shipmentCountry.value;
  const local=country!=='HK';
  const [city,region,postal]=checkoutLocalityFields.map(key=>local?shipmentInputs[key].value.trim():'');
  if(local&&(!city||!postal||(['US','CA','AU'].includes(country)&&!region))){
    shipmentStatus.textContent=paymentRecoveryCopy('請填寫城市、郵遞區號及適用的州或省。','Enter your city, postcode, and state or province where required.');
    return;
  }
  const street=address.replace(/\r\n/g,'\n');
  const fullAddress=[street,[city,region,postal].filter(Boolean).join(', '),rate.en].filter(Boolean).join('\n');
  Object.assign(order,{shippingDestination:country,shipName:name,shipPhone:phone,shipAddress:fullAddress,
    shippingStreet:street, shippingCity:city, shippingRegion:region, shippingPostalCode:postal});
  updateStoredOrder(order);
  renderPaymentOrder(order);
  window.dispatchEvent(new Event('tsun-payment-updated'));
  document.getElementById('customerEmail')?.focus({preventScroll:true});
});
shipmentEdit.addEventListener('click',()=>{
  const order=currentOrder;
  if(!needsCheckoutShipping(order)||order.shippingPaymentStarted||order.stripeSessionId||order.paypalOrderId||order.airwallexSessionId)return;
  delete order.shippingDestination;
  updateStoredOrder(order);
  renderPaymentOrder(order);
  window.dispatchEvent(new Event('tsun-payment-updated'));
  shipmentCountry.focus({preventScroll:true});
});

function validateShippingBeforePayment(order){
  if(!hasCheckoutShipping(order)){
    shipmentStatus.textContent=paymentRecoveryCopy('付款前請先確認配送資料。','Confirm delivery details before paying.');
    shipmentCountry.focus();
    return false;
  }
  if(needsCheckoutShipping(order)){
    order.shippingPaymentStarted=true;
    syncCheckoutShipping(order);
  }
  return true;
}
