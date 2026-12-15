const paidPage=document.getElementById('orderSuccess');
const paidCard=paidPage.querySelector('.paid-receipt');
function savePaidProgress(order){
  return updateStoredOrder(order)!==false;
}
function paidShippingReady(order){
  return ['shipName','shipPhone','shipAddress'].every(key=>String(order[key]||'').trim()) &&
    (!needsCheckoutShipping(order)||hasCheckoutShipping(order));
}
function paidDetailsReady(order){
  return paidShippingReady(order) && order.items?.length && order.customerEmail?.trim() &&
    !nfcProfileMissing(order.nfcProfile).length &&
    inspectOwnerPhone(order.ownerPhone,order.items[0].ownerCountry).valid;
}
function paidHistory(order,finished){
  try{history.replaceState({},document.title,location.pathname+
    (finished?'':'?checkout_resume='+encodeURIComponent(order.id))+location.hash);}catch{}
}
function displayPaidCard(mode,order){
  if(order!==currentOrder)return;
  paidPage.classList.add('pr-active');
  if(!paidPage.classList.contains('active'))go('orderSuccess');
  paidCard.querySelector('img').src=order.nfcProfile?.photoData||selectedNfcPortrait(order);
  renderPaidReceipt(paidCard,mode,order,paymentRecoveryCopy);
  if(mode==='done')paidHistory(order,true);
}
function openPaidDetails(order){
  if(order!==currentOrder)return;
  preparePaidOrderScreen(order);
  go('orderSuccess');
  if(!order.profileNeedsReplacement&&!order.isDemo){
    const shipping=paidShippingReady(order);
    const subtitle=paymentRecoveryCopy('已收到付款，請補充缺少的資料，毋須再次付款。',
      'Payment received. Please add the missing details. You don’t need to pay again.');
    document.getElementById('orderSuccessSubtitle').textContent=subtitle;
    document.getElementById('paidNfcSummaryText').textContent=shipping?
      paymentRecoveryCopy('送貨資料已保存，請檢查寵物檔案。','Delivery details saved. Please check the pet profile.'):subtitle;
    if(!shipping){
      for(const key of checkoutAddressFields){
        state[key]=order[key]||'';
        document.getElementById(key).value=state[key];
      }
    }
  }
}
const finishPaidOrder=paidOrderFlow({
  lock:(key,run)=>navigator.locks?.request?navigator.locks.request('8tsun8/paid/'+key,run):run(),
  lookup:order=>loadOrders().find(entry=>entry.id===order.id),
  save:savePaidProgress,ready:paidDetailsReady,missing:openPaidDetails,
  createProfile:createCloudPetProfile,submit:sendCompletedOrderEmail,show:displayPaidCard
});
function showPaidOrder(order,fresh=false){
  if(!order||order!==currentOrder||MERCHANT_ORDER_MODE||PROFILE_PREVIEW_MODE)return;
  if(order.language==='en'||order.language==='zh-Hant')TsunI18n.setLocale(order.language);
  if(order.isDemo||order.profileNeedsReplacement){openPaidDetails(order);return;}
  if(!paidIdentity(order))return;
  // Preserve a reload path until the server has accepted the job. Never put
  // credentials, customer data or the profile link in the checkout URL.
  if(savePaidProgress(order))paidHistory(order,false);
  if(fresh&&!orderEmailTasks.has(order.id))startPaymentEmail(order);
  return finishPaidOrder(order);
}
paidCard.querySelector('[data-receipt-retry]').onclick=()=>finishPaidOrder(currentOrder);
paidCard.querySelector('[data-receipt-edit]').onclick=()=>editNfcProfile();
paidCard.querySelector('[data-receipt-home]').onclick=()=>go('home');
paidCard.querySelector('[data-receipt-copy]').onclick=async()=>{
  const copied=await copyText(currentOrder.cloudProfile.publicUrl);
  toast(copied?paymentRecoveryCopy('連結已複製','Link copied'):paymentRecoveryCopy('請長按檔案按鈕複製連結','Press and hold the profile button to copy its link.'));
};
window.addEventListener('tsun-language-change',()=>{
  if(currentOrder && paidPage.classList.contains('active') && !paidCard.hidden)
    renderPaidReceipt(paidCard,paidCard.dataset.receiptState,currentOrder,paymentRecoveryCopy);
});
