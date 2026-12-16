// Keep one unfinished design in this browser. The checkout store owns shipping,
// credentials and payment recovery. A draft never opens or submits a payment.
(() => {
  'use strict';
  if (MERCHANT_ORDER_MODE || PROFILE_PREVIEW_MODE ||
      !['/', '/index.html', '/index'].includes(location.pathname)) return;
  const key = '8tsun8.design.v1';
  const ttl = 24 * 60 * 60 * 1000;
  const start = document.getElementById('tsunEnterBtn');
  const byId = id => document.getElementById(id);
  const clear = () => { try { localStorage.removeItem(key); } catch {} };
  const activePage = () => document.querySelector('.page.active')?.id;
  const editable = () => ['customize', 'confirm', 'petProfile', 'checkout'].includes(activePage()) &&
    !nfcEditingPaidOrder && currentOrder?.paymentStatus !== 'paid';
  const copy = (en, zh) => TsunI18n.locale === 'en' ? en : zh;

  function read(){
    try {
      const draft = JSON.parse(localStorage.getItem(key));
      if (!draft) return;
      if (draft.expires <= Date.now() || !Number.isFinite(draft.expires) ||
          !CUSTOMIZE_STEPS.includes(draft.step) || !Array.isArray(draft.items) ||
          !draft.items[draft.index]?.petName || !draft.items.every(item =>
            item?.designVersion === INCLUDED_BACK_CHARMS_VERSION &&
            Object.hasOwn(baseVariants, item.baseVariant) &&
            Array.isArray(item.decorItems?.front) && Array.isArray(item.decorItems?.back))) {
        clear(); return;
      }
      // A separate tab or the provider return may have finished this order.
      const previous = draft.orderId && loadOrders().find(o => o.id === draft.orderId);
      if (previous && (checkoutShippingLocked(previous) || previous.checkoutServerPaid)) {
        clear(); return;
      }
      return draft;
    } catch { clear(); }
  }

  // Also clean up on a payment return, even when the intro is not mounted.
  const paid = byId('orderSuccess');
  if (paid) new MutationObserver(() => {
    if (paid.classList.contains('active') && currentOrder?.paymentStatus === 'paid') {
      if (read()?.orderId === currentOrder.id) clear();
    }
  }).observe(paid, {attributes:true, attributeFilter:['class']});
  if (!start || RESUME_STRIPE_ON_STARTUP || RESUME_AIRWALLEX_ON_STARTUP ||
      AIRWALLEX_TEST_CHECKOUT) return;

  // Expire abandoned drafts on the next visit, even if the user stays on the home page.
  if (window.requestIdleCallback) window.requestIdleCallback(read);
  else setTimeout(read, 1500);
  let timer, bypass = false;
  // Only allow the editor's design fields, even if cart items are extended later.
  function fields(item){
    const {designVersion, petName, contactFont, ownerName, ownerCountry, ownerPhoneInput,
      ownerPhone, phoneConfirmation, baseVariant, baseLabel, breedName, selectedBreedKey, selectedBreedColor,
      faceKey, decorSideColours, decorItems, nfcProfile} = item;
    return {designVersion, petName, contactFont, ownerName, ownerCountry, ownerPhoneInput,
      ownerPhone, phoneConfirmation, baseVariant, baseLabel, breedName, selectedBreedKey, selectedBreedColor,
      faceKey, decorSideColours, decorItems, nfcProfile};
  }
  function save(){
    clearTimeout(timer);
    if (!editable() || !state.petName.trim() || checkoutShippingLocked(currentOrder)) return;
    const items = cartDesigns.map(fields);
    const index = currentCartIndex < 0 ? items.length : currentCartIndex;
    items[index] = fields(captureTagDesign());
    const draft = {
      expires:Date.now()+ttl, items, index, orderId:currentOrder?.id,
      step:currentBuilderTab(), page:activePage(), portraitChosen,
      more:document.querySelector('#petProfile .quick-more')?.open,
      category:state.breedCategory, search:state.breedSearch, decorSeq
    };
    // Unavailable or full storage must not interrupt checkout.
    try { localStorage.setItem(key, JSON.stringify(draft)); } catch { clear(); }
  }
  function schedule(){
    clearTimeout(timer);
    if (editable()) timer = setTimeout(save, 220);
  }
  for (const event of ['input','change','click','compositionend','pointerup']) {
    document.addEventListener(event, e => {
      if (!editable()) return;
      if (event === 'click' && (e.target.closest('[data-go="home"]') ||
          (e.target.closest('#customPrevBtn') && currentBuilderTab()==='name'))) save();
      else schedule();
    }, true);
  }
  const watch = new MutationObserver(schedule);
  for (const page of pages) watch.observe(page, {attributes:true, attributeFilter:['class']});
  const status = byId('nfcPhotoStatus');
  if (status) watch.observe(status, {childList:true});
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  function restore(draft){
    cartDesigns = draft.items;
    currentCartIndex = draft.index;
    const design = cartDesigns[currentCartIndex];
    applyTagDesign(design);
    const breed = breedByKey(design.selectedBreedKey);
    if (breed && ['en','zh-Hant'].some(lang => TsunI18n.t(breed.name,lang) === state.nfcProfile.breed))
      syncNfcBreedFromSelection();
    state.breedCategory = draft.category || 'all';
    state.breedSearch = draft.search || '';
    portraitChosen = !!draft.portraitChosen;
    decorSeq = draft.decorSeq || 1;
    furthestCustomizeStep = CUSTOMIZE_STEPS.indexOf(draft.step);
    byId('firstName').value = state.petName;
    byId('ownerName').value = state.ownerName;
    byId('breedSearch').value = state.breedSearch;
    setCustomizeStep(draft.step);
    if (['confirm', 'petProfile', 'checkout'].includes(draft.page) && isPhoneConfirmed()) {
      // Rebuild a local unpaid review using current prices. Recheck the NFC
      // preview before checkout and never restore a provider session here.
      const saved = draft.orderId && loadOrders().find(o => o.id === draft.orderId);
      const base = saved ? {id:saved.id, createdAt:saved.createdAt, pricingVersion:storefrontShipping.pricingVersion} : null;
      currentOrder = createOrderFromState(base);
      if (draft.page === 'confirm') {
        go('confirm');
        renderPaymentOrder(currentOrder);
      } else {
        openNfcDraft(false);
        document.querySelector('#petProfile .quick-more').open = !!draft.more;
      }
    } else {
      go('customize');
      if (draft.step !== 'name') scrollCustomizePanelToTop(draft.step);
    }
    schedule();
  }

  function offer(draft, direct){
    const dialog = document.createElement('dialog');
    dialog.id = 'tsunResumeDesign';
    dialog.translate = false;
    dialog.setAttribute('aria-labelledby','tsunResumeTitle');
    dialog.setAttribute('aria-describedby','tsunResumeHint');
    dialog.innerHTML = `<style>
      #tsunResumeDesign{box-sizing:border-box;width:min(360px,calc(100% - 32px));padding:28px 22px 16px;
        border:1px solid #dae8ed;border-radius:25px;background:linear-gradient(#e6f6fc,#fff 150px);
        margin:auto;text-align:center;color:#1f4151;box-shadow:0 12px 60px #102b4126}
      #tsunResumeDesign::backdrop{background:#132e4066}
      #tsunResumeDesign img{width:70px;height:70px;object-fit:contain;border-radius:50%;background:white;padding:5px}
      #tsunResumeDesign h2{font-size:22px;line-height:1.3;letter-spacing:0;margin:12px 0 8px}
      #tsunResumeDesign p{font-size:14px;line-height:1.55;color:#4c6975;margin:0 0 20px;overflow-wrap:anywhere}
      #tsunResumeDesign button{display:block;font:inherit;font-size:15px;font-weight:650;min-height:46px;
        color:inherit;background:none;border:none;cursor:pointer;width:100%;border-radius:28px;padding:9px 12px}
      #tsunResumeDesign .resume{background:#c4e5f6;margin-bottom:5px}
      #tsunResumeDesign button:focus-visible{outline:2px solid #347a98;outline-offset:2px}
      #tsunResumeDesign button:focus:not(:focus-visible){outline:0}
      #tsunResumeDesign .draft-paw{display:inline-grid;place-items:center;background:white;border-radius:50%;width:62px;height:62px;font-size:28px}
      #tsunResumeDesign .close-draft{position:absolute;top:6px;right:6px;font-size:23px;width:46px;font-weight:400}
    </style>
    <img alt=""><h2 id="tsunResumeTitle"></h2><p id="tsunResumeHint"></p>
    <button type="button" class="resume" autofocus></button>
    <button type="button" class="discard"></button>
    <button type="button" class="close-draft">×</button>`;
    const find = selector => dialog.querySelector(selector);
    const design = draft.items[draft.index];
    if (draft.portraitChosen) find('img').src = selectedNfcPortrait(design);
    else find('img').outerHTML = '<span class="draft-paw" aria-hidden="true">🐾</span>';
    find('h2').textContent = copy('Continue your design?', '繼續上次的設計？');
    find('p').textContent = copy(
      'Your draft for '+design.petName+' is saved in this browser for 24 hours.',
      design.petName+' 的設計草稿會在此瀏覽器保留 24 小時。');
    find('.resume').textContent = copy('Continue designing', '繼續設計');
    find('.discard').textContent = copy('Delete draft and start over', '清除草稿並重新開始');
    find('.close-draft').setAttribute('aria-label',copy('Close','關閉'));
    find('.close-draft').onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    function enter(resume){
      const latest = read();
      dialog.close();
      if (!resume) clear();
      if (!direct) {
        bypass = true;
        try { start.click(); } finally { bypass = false; }
      }
      if (resume && latest) {
        try { restore(latest); } catch {
          clear();
          go('name');
          toast(copy('This draft could not be restored.', '暫時無法恢復這份草稿。'));
        }
      }
    }
    find('.resume').onclick = () => enter(true);
    find('.discard').onclick = () => enter(false);
    document.body.append(dialog);
    dialog.showModal();
  }
  start.addEventListener('click', event => {
    if (bypass || !window.HTMLDialogElement?.prototype.showModal) return;
    const draft = read();
    if (!draft) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    offer(draft, false);
  }, true);
  // The receipt explicitly starts a separate design. Leave unrelated drafts alone.
  if (directTagDesign && tsunHomeEntry.searchParams.get('newOrder') !== '1' &&
      window.HTMLDialogElement?.prototype.showModal) {
    const draft = read();
    if (draft) offer(draft, true);
  }
})();
