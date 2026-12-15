/* Inlined after the storefront order state by the checkout shipping patch. */
const storefrontShipping=JSON.parse(document.getElementById('tsun-shipping-rates').textContent);
const checkoutAddressFields=['shipName','shipPhone','shipAddress'];
const checkoutLocalityFields=['shippingCity','shippingRegion','shippingPostalCode'];
const shipmentBox=document.getElementById('checkoutShipment');
const shipmentFields=document.getElementById('checkoutShipmentFields');
const shipmentCountry=document.getElementById('checkoutShippingDestination');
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

function checkoutShippingRequirements(country){
  const rate=storefrontShippingRate(country);
  const local=Boolean(rate&&country!=='HK');
  return {local,city:rate?.requireCity??local,postal:rate?.requirePostal??local,
    region:rate?.requireRegion??['US','CA','AU'].includes(country)};
}

function checkoutShippingLocked(order){
  return Boolean(order?.paymentStatus==='paid'||order?.shippingPaymentStarted||order?.stripeSessionId||order?.paypalOrderId||order?.airwallexSessionId);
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
  if(values.shippingDestination==='HK')for(const key of checkoutLocalityFields)values[key]='';
  return values;
}

function checkoutShippingErrors(values){
  const errors={};
  const copy=checkoutShippingCopy;
  const country=values.shippingDestination;
  const rate=storefrontShippingRate(country);
  if(!country)errors.shippingDestination=copy('請選擇配送國家或地區。','Choose a delivery country or region.');
  else if(!rate)errors.shippingDestination=copy('請從清單選擇有效的配送國家或地區。','Choose a valid delivery country or region from the list.');
  else if(!Number.isSafeInteger(rate.cents)||rate.cents<0)errors.shippingDestination=copy('暫時未能取得此地址的運費。請稍後重試，或聯絡客服協助完成付款。','We could not load the shipping price for this address. Retry shortly or contact us for help completing payment.');
  if(!values.shipName)errors.shipName=copy('請填寫收件人姓名。','Enter the recipient’s name.');
  else if(values.shipName.length>120)errors.shipName=copy('收件人姓名最多可填寫 120 個字元。','Use 120 characters or fewer for the recipient’s name.');
  if(!values.shipPhone)errors.shipPhone=copy('請填寫收件人電話。','Enter the recipient’s phone number.');
  else if(values.shipPhone.length>40)errors.shipPhone=copy('收件人電話最多可填寫 40 個字元。','Use 40 characters or fewer for the phone number.');
  else if(values.shipPhone.replace(/\D/g,'').length<7)errors.shipPhone=copy('電話號碼至少需要 7 位數字，請檢查是否漏填。','The phone number needs at least 7 digits. Check for any missing digits.');
  if(!values.shipAddress)errors.shipAddress=copy('請填寫完整街道地址，包括門牌、樓宇及單位（如適用）。','Enter the full street address, including the house/building number and unit where applicable.');
  else if(values.shipAddress.length>280)errors.shipAddress=copy('街道地址最多可填寫 280 個字元，請精簡後重試。','Use 280 characters or fewer for the street address.');
  const required=checkoutShippingRequirements(country);
  if(required.city&&!values.shippingCity)errors.shippingCity=copy('請填寫收貨城市。','Enter the delivery city.');
  else if(values.shippingCity.length>100)errors.shippingCity=copy('城市最多可填寫 100 個字元。','Use 100 characters or fewer for the city.');
  if(required.region&&!values.shippingRegion){
    errors.shippingRegion=country==='CA'?copy('加拿大地址需要填寫省份。','Enter the province for this Canadian address.')
      :country==='AU'?copy('澳洲地址需要填寫州或領地。','Enter the state or territory for this Australian address.')
      :country==='US'?copy('美國地址需要填寫州名。','Enter the state for this US address.')
      :copy('請填寫收貨地址的州或省。','Enter the state or province for the delivery address.');
  }else if(values.shippingRegion.length>100)errors.shippingRegion=copy('州或省最多可填寫 100 個字元。','Use 100 characters or fewer for the state or province.');
  if(required.postal&&!values.shippingPostalCode)errors.shippingPostalCode=copy('請填寫收貨地址的郵遞區號。','Enter the postcode for the delivery address.');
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

// Readiness is based on the current editable form, not an older saved address.
// This check has no side effects: typing and choosing a method never create a payment.
function isCheckoutShippingReady(order=currentOrder){
  if(!needsCheckoutShipping(order))return true;
  if(checkoutShippingLocked(order))return hasCheckoutShipping(order);
  const values=shipmentDraftId===order.id?readCheckoutShippingDraft():checkoutShippingValues(order);
  return Object.keys(checkoutShippingErrors(values)).length===0;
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
  const locked=checkoutShippingLocked(order);
  const ready=isCheckoutShippingReady(order);
  const errors=shipmentValidationAttempted&&!locked?checkoutShippingErrors(readCheckoutShippingDraft()):{};
  showCheckoutShippingErrors(errors);
  const count=Object.keys(errors).length;
  let status='';
  let error=false;
  if(locked&&!ready){
    error=true;
    status=checkoutShippingCopy('此付款已儲存的配送資料不完整。請先檢查付款狀態，或提供訂單編號聯絡客服。','This payment’s saved delivery details are incomplete. Check payment status or contact support with your order reference.');
  }else if(count){
    error=true;
    status=checkoutShippingCopy(`有 ${count} 項配送資料需要修改。請修正標紅的欄位，再按付款按鈕繼續。`,
      `Please correct ${count===1?'the highlighted delivery field':`the ${count} highlighted delivery fields`}, then continue with your payment button.`);
  }else if(shipmentSaveIssue){
    error=true;
    status=checkoutShippingCopy('這個瀏覽器暫時無法儲存配送資料。你填寫的內容仍保留在本頁，請允許網站儲存資料或釋出瀏覽器空間，再按付款按鈕重試。',
      'This browser could not save your delivery details. Your entries are still here. Allow website storage or free some browser space, then retry your payment button.');
  }else if(locked){
    status=checkoutShippingCopy('配送資料已鎖定到此付款。','This payment is linked to the saved delivery address.');
  }else if(ready){
    status=checkoutShippingCopy('配送資料已填妥，可直接選擇付款方式並付款。','Your delivery details are complete. Choose a payment method and continue to pay.');
  }else{
    status=checkoutShippingCopy('填妥收貨資料後，即可直接選擇付款方式並付款。','Fill in your delivery details, then choose a payment method and continue to pay.');
  }
  shipmentStatus.textContent=status;
  shipmentStatus.classList.toggle('checkout-shipping-error',error);
  shipmentStatus.classList.toggle('checkout-shipping-confirmed',ready&&!error);
  shipmentBox.dataset.shippingState=error?'error':locked?'locked':ready?'ready':'draft';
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
  }else if(locked){
    shipmentCountry.value=order.shippingDestination;
    shipmentInputs.shipName.value=order.shipName||'';
    shipmentInputs.shipPhone.value=order.shipPhone||'';
    shipmentInputs.shipAddress.value=order.shippingStreet||'';
    for(const key of checkoutLocalityFields)shipmentInputs[key].value=order[key]||'';
  }
  for(const option of shipmentCountry.options){
    const rate=storefrontShippingRate(option.value);
    if(rate)option.textContent=checkoutShippingCopy(rate.zh,rate.en);
  }
  const required=checkoutShippingRequirements(shipmentCountry.value);
  document.getElementById('checkoutShippingLocality').hidden=!required.local;
  shipmentInputs.shippingCity.required=required.city;
  shipmentInputs.shippingPostalCode.required=required.postal;
  shipmentInputs.shippingRegion.required=required.region;
  shipmentFields.disabled=locked;
  refreshCheckoutShippingFeedback(order);
}

function showShippingTotals(order,pricing){
  const modern=needsCheckoutShipping(order);
  const checkoutActive=document.getElementById('checkout').classList.contains('active');
  const confirmed=hasCheckoutShipping(order);
  const quoted=modern&&(checkoutActive||confirmed);
  const country=checkoutActive&&!checkoutShippingLocked(order)?shipmentCountry.value:order.shippingDestination;
  const rate=quoted?storefrontShippingRate(country):null;
  const shipping=Number.isSafeInteger(rate?.cents)&&rate.cents>=0?rate.cents/100:null;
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

// Explain invalid fields after an explicit payment attempt without saving or creating a payment.
function reviewCheckoutShipping(order=currentOrder){
  if(!needsCheckoutShipping(order))return true;
  // Autofill can change the country without firing change; reveal its locality before guiding focus.
  syncCheckoutShipping(order);
  shipmentValidationAttempted=true;
  const errors=refreshCheckoutShippingFeedback(order);
  const first=Object.keys(errors)[0];
  if(first){focusCheckoutShippingTarget(shipmentValidationFields[first]);return false;}
  if(!isCheckoutShippingReady(order)){focusCheckoutShippingTarget(shipmentStatus);return false;}
  return true;
}

function checkoutShippingDraftChanged(){
  if(!currentOrder||checkoutShippingLocked(currentOrder))return;
  shipmentSaveIssue='';
  refreshCheckoutShippingFeedback(currentOrder);
  // Only refresh delivery readiness. Do not warm providers or make API calls while the user types.
  window.dispatchEvent(new Event('tsun-shipping-updated'));
}
shipmentCountry.addEventListener('change',()=>{
  if(currentOrder&&!checkoutShippingLocked(currentOrder)){
    renderPaymentOrder(currentOrder);
    checkoutShippingDraftChanged();
  }
});
for(const input of Object.values(shipmentInputs))input.addEventListener('input',checkoutShippingDraftChanged);
window.addEventListener('tsun-language-change',()=>{if(currentOrder&&needsCheckoutShipping(currentOrder))syncCheckoutShipping(currentOrder);});

// Every provider calls this synchronously from the customer's payment action.
// Persist the canonical address before mutating or binding the order, then continue in the same action.
function validateShippingBeforePayment(order){
  if(!needsCheckoutShipping(order))return true;
  if(checkoutShippingLocked(order))return hasCheckoutShipping(order)||reviewCheckoutShipping(order);
  shipmentSaveIssue='';
  if(!reviewCheckoutShipping(order))return false;
  const values=readCheckoutShippingDraft();
  const shipping={shippingDestination:values.shippingDestination,shipName:values.shipName,shipPhone:values.shipPhone,
    shipAddress:checkoutFullAddress(values),shippingStreet:values.shipAddress,shippingCity:values.shippingCity,
    shippingRegion:values.shippingRegion,shippingPostalCode:values.shippingPostalCode,shippingPaymentStarted:true};
  // Blocked/full browser storage must not silently advance with an unsaved or stale address.
  try{updateStoredOrder({...order,...shipping});}
  catch(error){shipmentSaveIssue='payment';refreshCheckoutShippingFeedback(order);focusCheckoutShippingTarget(shipmentStatus);return false;}
  Object.assign(order,shipping);
  shipmentValidationAttempted=false;
  renderPaymentOrder(order);
  window.dispatchEvent(new Event('tsun-payment-updated'));
  return true;
}
