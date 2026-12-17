(()=>{
 const card=document.createElement('section'), win=document.createElement('dialog');
 card.id='luckyTry'; win.id='luckyView';win.className='tagDialog';win.setAttribute('aria-labelledby','luckyTitle');
 card.translate=false;win.translate=false;
 demo.querySelector('.lt-fine').after(card);document.body.append(win);
 const english=()=>document.documentElement.lang.startsWith('en');
 const t=(zh,en)=>english()?en:zh;
 let active=false,version=0,ready;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let step=0,playing=!reduced.matches,inView=false,timer,frames;
 const pick=s=>card.querySelector(s);
 function label(){
  const name=t('管理 NFC 檔案','Manage NFC Profile'),lost=t('走失模式','Lost mode'),poster=t('尋狗海報','Lost dog poster'),share=t('分享海報','Share poster');
  const face='<img alt="" width="56" height="56" src="'+faceURL+'">';
  const pet='<div class="lgPet">'+face+'<b>Lucky</b></div>';
  const mock='<img class="lgPrint" alt="" width="120" height="160">';
  const focus=x=>'<span class="lgTap">'+x+'</span>';
  const area=t('九龍公園','Kowloon Park');
  frames=[
   [t('點右上角頭像，選「管理 NFC 檔案」。','Tap the profile icon, then Manage NFC Profile.'),
    '<div class="lgHead">8 TSUN 8 <svg viewBox="0 0 32 32" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2"><circle cx="16" cy="10" r="5"/><path d="M6 27c0-12 20-12 20 0"/></svg></div>'+focus(name)+'<span>'+t('查詢訂單進度','Track My Order')+'</span>'],
   [t('登入後，打開毛孩的檔案。','Sign in and open your pet’s profile.'),'<b>'+name+'</b>'+face+focus('Lucky &nbsp; ›')],
   [t('在「走失模式」旁點「開啟」。','Tap Turn on next to Lost mode.'),pet+'<div class="lgHead">'+lost+focus(t('開啟','Turn on'))+'</div>'],
   [t('可填寫地點、時間和留言，再確認開啟。','Add a place, time and note if you like, then confirm.'),'<div class="lgEntry">'+area+' · 15:30</div><div class="lgEntry">'+t('牠有點膽小，請別追牠。','Lucky is shy. Please don’t chase him.')+'</div>'+focus(t('確認開啟走失模式','Turn on lost mode'))],
   [t('點「尋狗海報」，自動生成海報。','Tap Lost dog poster to create one.'),'<div class="lgPair">'+mock+focus(poster)+'</div>'],
   [t('點「分享海報」，或儲存圖片再發佈。','Share the poster or save it to post later.'),'<div class="lgPair">'+mock+'<div class="lgStack">'+focus(share)+'<span>WhatsApp</span><span>Instagram</span><span>Facebook</span></div></div>']
  ];
  card.innerHTML='<small>'+t('走失模式教學 · 示範','LOST MODE · DEMO')+'</small><h2>'+t('希望永遠用不上，<br>但我們為你準備好了。','We hope you’ll never need it.<br>But it’s here if you do.')+'</h2><div class="lgStage" aria-hidden="true"></div><div class="lgCaption"></div><div class="lgBar"><div class="lgDots"></div><button type="button" class="lgPlay"></button></div><button type="button" class="lgTry">'+t('體驗走失模式','Try Lost Mode')+' →</button>';
  frames.forEach(([caption],i)=>{
   const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',(i+1)+' · '+caption);
   b.onclick=()=>{playing=false;step=i;paint()};pick('.lgDots').append(b);
  });
  pick('.lgTry').onclick=()=>openDemo(false);
  pick('.lgPlay').onclick=()=>{
   if(!playing&&step===5){step=0;playing=true;paint();return}
   playing=!playing;scheduleGuide();
  };
  paint();
 }
 function paint(){
  pick('.lgStage').innerHTML='<div class="lgSheet">'+frames[step][1]+'</div>';
  pick('.lgCaption').textContent=frames[step][0];
  [...pick('.lgDots').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===step)));
  const preview=pick('.lgPrint');
  if(preview){
   const lang=english()?'en':'zh-Hant';
   const url=location.origin+'/?lang='+lang+'&show=lucky-lost';
   const data=sampleReport();
   loadQR().then(()=>art(true,url,data)).then(src=>{preview.src=src}).catch(()=>{preview.src=faceURL});
  }
  scheduleGuide();
 }
 function scheduleGuide(){
  clearTimeout(timer);
  const running=playing&&inView&&!document.hidden&&!win.open;
  card.classList.toggle('lgPaused',!running);
  const play=pick('.lgPlay');
  play.textContent=playing?'Ⅱ':step===5?'↻':'▶';
  play.setAttribute('aria-label',playing?t('暫停教學','Pause tutorial'):step===5?t('重播教學','Replay tutorial'):t('播放教學','Play tutorial'));
  if(running)timer=setTimeout(()=>{if(step===5){playing=false;scheduleGuide()}else{step++;paint()}},3100);
 }
 label();window.addEventListener('tsun-language-change',label);
 bindLessonSwipe(card,()=>clearTimeout(timer),scheduleGuide,dir=>{
  playing=false;step=(step+dir+frames.length)%frames.length;paint();
 });
 lessonHint(card);
 new IntersectionObserver(([entry])=>{inView=entry.intersectionRatio>=.45;scheduleGuide()},{threshold:[0,.45]}).observe(card);
 document.addEventListener('visibilitychange',scheduleGuide);
 win.addEventListener('close',scheduleGuide);
 if(tsunHomeEntry.searchParams.get('show')==='lost-guide')window.addEventListener('load',()=>requestAnimationFrame(()=>card.scrollIntoView({block:'center'})),{once:true});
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
  if(location.hostname.endsWith('.vercel.app')){
   const trial=document.createElement('a');trial.href='/owner-sample.html?lang='+(english()?'en':'zh-Hant')+'#rescue';
   trial.textContent=t('試用上報、地圖與分享 →','Try reports, map & sharing →');
   trial.style.cssText='display:block;text-align:center;padding:12px;color:#195950;font-weight:650;background:#e5f4f2';
   tabs.after(trial);
  }
  win.showModal();scheduleGuide();show(0);
 }
 win.onclose=()=>{version++;win.replaceChildren()};
 function loadQR(){
   if(!ready)ready=new Promise((ok,fail)=>{
    const script=document.createElement('script');script.src='/pet-qr.js';script.onload=ok;script.onerror=()=>{ready=null;fail()};document.head.append(script);
   });
   return ready;
 }
 function sampleReport(){
  return {area:t('九龍公園','Kowloon Park'),seen:'15:30',note:t('牠有點膽小，請別追牠。','Lucky is shy. Please don’t chase him.')};
 }
 function show(index){
  const id=++version,en=english(),lang=en?'en':'zh-Hant',body=win.querySelector('.luckyContent');
  win.querySelector('.luckySwitch').setAttribute('aria-checked',String(active));
  [...win.querySelector('.luckyTabs').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)));
  win.scrollTop=0;
  const report=sampleReport();
  if(index){
   body.textContent=t('正在製作…','Preparing…');
   const url=location.origin+'/?lang='+lang+'&show='+(active?'lucky-lost':'lucky-profile');
   loadQR().then(()=>art(index===1,url,report)).then(src=>{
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