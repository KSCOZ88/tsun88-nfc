(()=>{
 const card=document.createElement('section'), win=document.createElement('dialog');
 card.id='luckyTry'; win.id='luckyView';win.className='tagDialog';win.setAttribute('aria-labelledby','luckyTitle');
 card.translate=false;win.translate=false;
 demo.after(card);document.body.append(win);
 const english=()=>document.documentElement.lang.startsWith('en');
 const t=(zh,en)=>english()?en:zh;
 let active=false,version=0,ready;
 function label(){
  card.innerHTML='<img loading="lazy" alt="" width="76" height="76" src="'+faceURL+'"><div><h2>'+t('如果有一天，牠走失了……','What if your pet goes missing?')+'</h2><button type="button">'+t('體驗走失模式','Try Lost Mode')+' →</button></div>';
  card.querySelector('button').onclick=()=>openDemo(false);
 }
 label();window.addEventListener('tsun-language-change',label);
 function openDemo(on){
  active=on;
  win.innerHTML='<div class="luckyTop"><button type="button" class="tagClose" aria-label="'+t('關閉','Close')+'">×</button><small>'+t('示範 · 樣本資料','DEMO · SAMPLE DATA')+'</small><h2 id="luckyTitle">Lucky</h2><button type="button" role="switch" class="luckySwitch"><span>'+t('走失模式','Lost Mode')+'</span><i aria-hidden="true"></i></button><div class="luckyTabs"></div></div><div class="luckyContent"></div>';
  win.querySelector('.tagClose').onclick=()=>win.close();
  const toggle=win.querySelector('.luckySwitch');
  toggle.onclick=()=>{active=!active;show(0)};
  const tabs=win.querySelector('.luckyTabs');
  [t('拾獲者畫面','Finder view'),t('生成海報','Make poster'),t('檔案二維碼','Profile QR')].forEach((name,i)=>{
    const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=()=>show(i);tabs.append(b);
  });
  win.showModal();show(0);
 }
 win.onclose=()=>{version++;win.replaceChildren()};
 function show(index){
  const id=++version,en=english(),lang=en?'en':'zh-Hant',body=win.querySelector('.luckyContent');
  win.querySelector('.luckySwitch').setAttribute('aria-checked',String(active));
  [...win.querySelector('.luckyTabs').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)));
  win.scrollTop=0;
  const report={area:t('最後出現地點 · 九龍公園','Last seen · Kowloon Park'),note:t('牠有點膽小，請別追牠。','Lucky is shy. Please don’t chase him.')};
  if(index){
   body.textContent=t('正在製作…','Preparing…');
   if(!ready)ready=new Promise((ok,fail)=>{
    const script=document.createElement('script');script.src='/pet-qr.js';script.onload=ok;script.onerror=()=>{ready=null;fail()};document.head.append(script);
   });
   const url=location.origin+'/?lang='+lang+'&show='+(active?'lucky-lost':'lucky-profile');
   ready.then(()=>art(index===1,url,report)).then(src=>{
    if(version!==id)return;
    const img=new Image();img.src=src;img.alt=index===1?t('Lucky 尋狗海報示範','Sample Lucky poster'):t('Lucky 示範檔案二維碼','Lucky demo profile QR');
    const note=document.createElement('p');note.textContent=t('掃碼只會開啟 Lucky 示範檔案。','Scan to open Lucky’s demo profile only.');
    body.replaceChildren(img,note);
   }).catch(()=>{if(version===id)body.textContent=t('無法製作，請點選重試。','Could not create image. Tap the tab to retry.')});
   return;
  }
  const pet={profile_language:lang,pet_name:'Lucky',photo_data:faceURL,base_variant:'pink3',breed:t('唐狗','Mixed breed'),gender:'male',coat_marks:t('紅棕色','Red-brown')};
  const root=renderScanPreview(body,pet,{sample:true});
  if(active){
   const banner=root.querySelector('.lost-banner'),hero=root.querySelector('header.hero')||root.querySelector('.hero');
   const title=banner.querySelector('.lb-title'),sub=banner.querySelector('.lb-sub');
   const card=banner.closest('.card'),demo=true;
   let alertPanel;
   const placeholder=document.createComment('demo');
   __ALERT__
  }
 }
 async function art(poster,url,details){
   const petName='Lucky',demo=true,photo=()=>faceURL,showPhone=false;
   const __CANVAS__
   return canvas.toDataURL('image/png');
 }
 const view=tsunHomeEntry.searchParams.get('show');
 if(!directTagDesign&&['lucky-profile','lucky-lost'].includes(view))window.addEventListener('load',()=>openDemo(view==='lucky-lost'),{once:true});
})();