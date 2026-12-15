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
const shipmentValidationFields={shippingDestination:shipmentCountry,...shipmentInputs};
let shipmentDraftId=null;
let shipmentValidationAttempted=false;
let shipmentSaveIssue='';

function checkoutShippingCopy(chinese,english){
  return String(window.TsunI18n?.locale||document.documentElement.lang||'en').toLowerCase().startsWith('zh')?chinese:english;
}

function needsCheckoutShipping(order){
  return order?.pricingVersion===storefrontShipping.pricingVersion;
}

function storefrontShippingRate(country){
  return Object.hasOwn(storefrontShipping.destinations,country)?storefrontShipping.destinations[country]:null;
}

function checkoutShippingLocked(order){
  return Boolean(order?.shippingPaymentStarted||order?.stripeSessionId||order?.paypalOrderId||order?.airwallexSessionId);
}

function checkoutShippingValues(order){
  const read=key=>typeof order?.[key]==='string'?order[key].trim():'';
  return {shippingDestination:typeof order?.shippingDestination==='string'?order.shippingDestination:'',shipName:read('shipName'),shipPhone:read('shipPhone'),
    shipAddress:read('shippingStreet'),shippingCity:read('shippingCity'),shippingRegion:read('shippingRegion'),shippingPostalCode:read('shippingPostalCode')};
}

function readCheckoutShippingDraft(){
  const values={shippingDestination:shipmentCountry.value};
  for(const [key,input] of Object.entries(shipmentInputs))values[key]=input.value.trim();
  values.shipAddress=values.shipAddress.replace(/\r\n/g,'\n');
  const rate=storefrontShippingRate(values.shippingDestination);
  if(values.shippingDestination==='HK'||!Number.isSafeInteger(rate?.cents))for(const key of checkoutLocalityFields)values[key]='';
  return values;
}

function checkoutShippingErrors(values){
  const errors={};
  const copy=checkoutShippingCopy;
  const country=values.shippingDestination;
  const rate=storefrontShippingRate(country);
  if(!country)errors.shippingDestination=copy('請選擇配送國家或地區。','Choose a delivery country or region.');
  else if(!rate||!Number.isSafeInteger(rate.cents))errors.shippingDestination=copy('此目的地暫未提供網上運費報價，請先聯絡客服確認配送及運費。','Online shipping is not available for this destination. Contact us to confirm delivery and the shipping cost.');
  if(!values.shipName)errors.shipName=copy('請填寫收件人姓名。','Enter the recipient’s name.');
  else if(values.shipName.length>120)errors.shipName=copy('收件人姓名最多可填寫 120 個字元。','Use 120 characters or fewer for the recipient’s name.');
  if(!values.shipPhone)errors.shipPhone=copy('請填寫收件人電話。','Enter the recipient’s phone number.');
  else if(values.shipPhone.length>40)errors.shipPhone=copy('收件人電話最多可填寫 40 個字元。','Use 40 characters or fewer for the phone number.');
  else if(values.shipPhone.replace(/\D/g,'').length<7)errors.shipPhone=copy('電話號碼至少需要 7 位數字，請檢查是否漏填。','The phone number needs at least 7 digits. Check for any missing digits.');
  if(!values.shipAddress)errors.shipAddress=copy('請填寫完整街道地址，包括門牌、樓宇及單位（如適用）。','Enter the full street address, including the house/building number and unit where applicable.');
  else if(values.shipAddress.length<8)errors.shipAddress=copy('地址太短，至少需要 8 個字元；請補上街道、門牌及單位等完整資料。','The address is too short (minimum 8 characters). Include the street, house/building number and unit where applicable.');
  else if(values.shipAddress.length>280)errors.shipAddress=copy('街道地址最多可填寫 280 個字元，請精簡後重試。','Use 280 characters or fewer for the street address.');
  const local=Boolean(rate&&Number.isSafeInteger(rate.cents)&&country!=='HK');
  if(local&&!values.shippingCity)errors.shippingCity=copy('請填寫收貨城市。','Enter the delivery city.');
  else if(values.shippingCity.length>100)errors.shippingCity=copy('城市最多可填寫 100 個字元。','Use 100 characters or fewer for the city.');
  if(local&&['US','CA','AU'].includes(country)&&!values.shippingRegion){
    errors.shippingRegion=country==='CA'?copy('加拿大地址需要填寫省份。','Enter the province for this Canadian address.')
      :country==='AU'?copy('澳洲地址需要填寫州或領地。','Enter the state or territory for this Australian address.')
      :copy('美國地址需要填寫州名。','Enter the state for this US address.');
  }else if(values.shippingRegion.length>100)errors.shippingRegion=copy('州或省最多可填寫 100 個字元。','Use 100 characters or fewer for the state or province.');
  if(local&&!values.shippingPostalCode)errors.shippingPostalCode=copy('請填寫收貨地址的郵遞區號。','Enter the postcode for the delivery address.');
  else if(values.shippingPostalCode.length>24)errors.shippingPostalCode=copy('郵遞區號最多可填寫 24 個字元。','Use 24 characters or fewer for the postcode.');
  return errors;
}

function checkoutFullAddress(values){
  return [values.shipAddress,[values.shippingCity,values.shippingRegion,values.shippingPostalCode].filter(Boolean).join(', '),
    storefrontShippingRate(values.shippingDestination)?.en].filter(Boolean).join('\n');
}

function hasCheckoutShipping(order){
  if(!needsCheckoutShipping(order))return true;
  const values=checkoutShippingValues(order);
  return Object.keys(checkoutShippingErrors(values)).length===0&&order.shipAddress===checkoutFullAddress(values);
}

function showCheckoutShippingErrors(errors){
  for(const [key,input] of Object.entries(shipmentValidationFields)){
    const message=errors[key]||'';
    const error=document.getElementById(input.id+'Error');
    if(message)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
    input.closest('.field')?.classList.toggle('checkout-field-invalid',Boolean(message));
    if(error){error.textContent=message;error.hidden=!message;}
  }
}

function refreshCheckoutShippingFeedback(order=currentOrder){
  const confirmed=hasCheckoutShipping(order);
  const locked=checkoutShippingLocked(order);
  const values=readCheckoutShippingDraft();
  const errors=shipmentValidationAttempted&&!confirmed&&!locked?checkoutShippingErrors(values):{};
  showCheckoutShippingErrors(errors);
  const count=Object.keys(errors).length;
  let status='';
  let error=false;
  if(locked&&!confirmed){
    error=true;
    status=checkoutShippingCopy('此付款已儲存的配送資料不完整。請先檢查付款狀態，或提供訂單編號聯絡客服。','This payment’s saved delivery details are incomplete. Check payment status or contact support with your order reference.');
  }else if(count){
    error=true;
    status=checkoutShippingCopy(`有 ${count} 項配送資料需要修改。請修正標紅的欄位，再按「確認配送資料」。`,
      `Please correct ${count===1?'the highlighted delivery field':`the ${count} highlighted delivery fields`}, then select “Confirm delivery details”.`);
  }else if(shipmentSaveIssue){
    error=true;
    status=shipmentSaveIssue==='edit'
      ?checkoutShippingCopy('這個瀏覽器暫時無法儲存修改。已確認的地址仍保留，請允許網站儲存資料或釋出瀏覽器空間，再按「修改配送資料」重試。',
        'This browser could not save the change. Your confirmed address is unchanged. Allow website storage or free some browser space, then select “Edit delivery details” again.')
      :checkoutShippingCopy('這個瀏覽器暫時無法儲存配送資料。你填寫的內容仍保留在本頁，請允許網站儲存資料或釋出瀏覽器空間，再按「確認配送資料」重試。',
        'This browser could not save your delivery details. Your entries are still here. Allow website storage or free some browser space, then select “Confirm delivery details” again.');
  }else if(confirmed){
    status=locked?checkoutShippingCopy('配送資料已鎖定到此付款。','This payment is linked to the confirmed delivery address.')
      :checkoutShippingCopy('已確認配送資料，可以繼續付款。','Delivery details confirmed. You can now pay.');
  }else if(storefrontShippingRate(values.shippingDestination)&&!Number.isSafeInteger(storefrontShippingRate(values.shippingDestination).cents)){
    error=true;
    status=checkoutShippingCopy('此目的地暫需聯絡客服確認配送及運費，確認前無法進行網上付款。','Contact us to confirm delivery and shipping to this destination before paying online.');
  }else if(shipmentValidationAttempted){
    status=checkoutShippingCopy('資料已填妥，請按「確認配送資料」儲存後繼續付款。','Your details are complete. Select “Confirm delivery details” to save them and continue to payment.');
  }else{
    status=checkoutShippingCopy('請填寫收貨資料，再按「確認配送資料」繼續付款。','Enter your delivery details, then select “Confirm delivery details” to continue.');
  }
  shipmentStatus.textContent=status;
  shipmentStatus.classList.toggle('checkout-shipping-error',error);
  shipmentStatus.classList.toggle('checkout-shipping-confirmed',confirmed&&!error);
  shipmentBox.dataset.shippingState=error?'error':confirmed?'confirmed':'draft';
  return errors;
}

function focusCheckoutShippingTarget(target){
  if(!target)return;
  target.style.scrollMarginTop='120px';
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'center',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}

function syncCheckoutShipping(order){
  if(!shipmentBox)return;
  const needed=needsCheckoutShipping(order);
  shipmentBox.hidden=!needed;
  if(!needed)return;
  const confirmed=hasCheckoutShipping(order);
  const locked=checkoutShippingLocked(order);
  if(shipmentDraftId!==order.id){
    shipmentDraftId=order.id;
    shipmentValidationAttempted=false;
    shipmentSaveIssue='';
    shipmentCountry.value=order.shippingDestination||'';
    shipmentInputs.shipName.value=order.shipName||'';
    shipmentInputs.shipPhone.value=order.shipPhone||'';
    shipmentInputs.shipAddress.value=order.shippingStreet||order.shipAddress||'';
    for(const key of checkoutLocalityFields)shipmentInputs[key].value=order[key]||'';
  }else if(confirmed){
    shipmentCountry.value=order.shippingDestination;
    shipmentInputs.shipName.value=order.shipName;
    shipmentInputs.shipPhone.value=order.shipPhone;
    shipmentInputs.shipAddress.value=order.shippingStreet;
    for(const key of checkoutLocalityFields)shipmentInputs[key].value=order[key]||'';
  }
  for(const option of shipmentCountry.options){
    const rate=storefrontShippingRate(option.value);
    if(rate)option.textContent=checkoutShippingCopy(rate.zh,rate.en);
  }
  const rate=storefrontShippingRate(shipmentCountry.value);
  const local=Boolean(rate&&shipmentCountry.value!=='HK'&&Number.isSafeInteger(rate.cents));
  document.getElementById('checkoutShippingLocality').hidden=!local;
  shipmentInputs.shippingCity.required=local;
  shipmentInputs.shippingPostalCode.required=local;
  shipmentInputs.shippingRegion.required=local&&['US','CA','AU'].includes(shipmentCountry.value);
  shipmentFields.disabled=confirmed||locked;
  shipmentConfirm.hidden=confirmed||locked;
  // Even an empty country must be actionable so confirmation can explain every missing field.
  shipmentConfirm.disabled=false;
  shipmentEdit.hidden=!confirmed||locked;
  refreshCheckoutShippingFeedback(order);
}

function showShippingTotals(order,pricing){
  const modern=needsCheckoutShipping(order);
  const checkoutActive=document.getElementById('checkout').classList.contains('active');
  const confirmed=hasCheckoutShipping(order);
  const quoted=modern&&(checkoutActive||confirmed);
  const country=checkoutActive&&!confirmed&&!checkoutShippingLocked(order)?shipmentCountry.value:order.shippingDestination;
  const rate=quoted?storefrontShippingRate(country):null;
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

// Used by the payment-method review button and provider guards; it never confirms or creates a payment.
function reviewCheckoutShipping(order=currentOrder){
  if(!needsCheckoutShipping(order)||hasCheckoutShipping(order))return true;
  syncCheckoutShipping(order);
  shipmentValidationAttempted=true;
  const errors=refreshCheckoutShippingFeedback(order);
  const first=Object.keys(errors)[0];
  focusCheckoutShippingTarget(checkoutShippingLocked(order)?shipmentStatus:first?shipmentValidationFields[first]:shipmentConfirm);
  return false;
}

shipmentCountry.addEventListener('change',()=>{if(currentOrder)renderPaymentOrder(currentOrder);});
for(const input of Object.values(shipmentInputs))input.addEventListener('input',()=>{
  if(currentOrder&&shipmentValidationAttempted)refreshCheckoutShippingFeedback(currentOrder);
});
shipmentConfirm.addEventListener('click',()=>{
  const order=currentOrder;
  if(!needsCheckoutShipping(order)||checkoutShippingLocked(order))return;
  if(hasCheckoutShipping(order)){syncCheckoutShipping(order);window.dispatchEvent(new Event('tsun-payment-updated'));return;}
  // Autofill can update the country without firing change; reveal its required locality fields before guiding focus.
  syncCheckoutShipping(order);
  shipmentValidationAttempted=true;
  shipmentSaveIssue='';
  const values=readCheckoutShippingDraft();
  const errors=refreshCheckoutShippingFeedback(order);
  const first=Object.keys(errors)[0];
  if(first){focusCheckoutShippingTarget(shipmentValidationFields[first]);return;}
  const shipping={shippingDestination:values.shippingDestination,shipName:values.shipName,shipPhone:values.shipPhone,
    shipAddress:checkoutFullAddress(values),shippingStreet:values.shipAddress,shippingCity:values.shippingCity,
    shippingRegion:values.shippingRegion,shippingPostalCode:values.shippingPostalCode};
  // Saving may fail when browser storage is blocked/full. Do not leave a mutated order falsely confirmed.
  try{updateStoredOrder({...order,...shipping});}
  catch(error){shipmentSaveIssue='confirm';refreshCheckoutShippingFeedback(order);focusCheckoutShippingTarget(shipmentStatus);return;}
  Object.assign(order,shipping);
  shipmentValidationAttempted=false;
  renderPaymentOrder(order);
  window.dispatchEvent(new Event('tsun-payment-updated'));
  document.getElementById('customerEmail')?.focus({preventScroll:true});
});
shipmentEdit.addEventListener('click',()=>{
  const order=currentOrder;
  if(!needsCheckoutShipping(order)||checkoutShippingLocked(order))return;
  const editable={...order};
  delete editable.shippingDestination;
  try{updateStoredOrder(editable);}
  catch(error){shipmentSaveIssue='edit';refreshCheckoutShippingFeedback(order);focusCheckoutShippingTarget(shipmentStatus);return;}
  delete order.shippingDestination;
  shipmentSaveIssue='';
  shipmentValidationAttempted=false;
  renderPaymentOrder(order);
  window.dispatchEvent(new Event('tsun-payment-updated'));
  shipmentCountry.focus({preventScroll:true});
});
window.addEventListener('tsun-language-change',()=>{if(currentOrder&&needsCheckoutShipping(currentOrder))syncCheckoutShipping(currentOrder);});

function validateShippingBeforePayment(order){
  if(!hasCheckoutShipping(order))return reviewCheckoutShipping(order);
  if(needsCheckoutShipping(order)){
    order.shippingPaymentStarted=true;
    syncCheckoutShipping(order);
  }
  return true;
}
