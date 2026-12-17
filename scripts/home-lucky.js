(()=>{
 const card=document.createElement('section'), win=document.createElement('dialog');
 card.id='luckyTry'; win.id='luckyView';win.className='tagDialog';win.setAttribute('aria-labelledby','luckyTitle');
 card.translate=false;win.translate=false;
 demo.querySelector('.lt-show').after(card);document.body.append(win);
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
 let stage=0,shot='',place='',time='',note='';
 function clearCase(){
  if(shot)URL.revokeObjectURL(shot);
  stage=0;shot=place=time=note='';
 }
 function openCase(){
  clearCase();active=true;show(3);
 }
 function walk(body){
  const panel=document.createElement('section');
  panel.className='lWalk';panel.tabIndex=-1;
  body.replaceChildren(panel);
  const add=(tag,text='',cls='',parent=panel)=>{
   const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;
  };
  const action=(label,fn,cls='primary')=>{
   const b=add('button',label,cls);b.type='button';b.onclick=fn;return b;
  };
  const go=n=>{stage=n;show(3)};
  const titles=[t('在官網發佈尋狗啟事','Post a lost dog alert'),t('官網上的尋狗啟事','Public listing'),t('我見過 Lucky','I spotted Lucky'),t('線索已送達主人','Sighting sent to the owner'),t('主人收到的線索','Owner’s inbox'),t('確認已找回 Lucky？','Is Lucky home safe?'),t('Lucky 已回家','Lucky is home')];
  const step=[1,1,2,2,3,4,4][stage];
  const head=add('div',step+' / 4  ·  '+[t('主人刊登','Post'),t('路人上報','Report'),t('主人查看','Review'),t('找回下架','Remove')][step-1],'phase');
  const track=add('div','','track');
  for(let i=1;i<=4;i++)add('span','',i<=step?'done':'',track);
  const title=add('h3',titles[stage]);panel.setAttribute('aria-label',title.textContent);
  const report=sampleReport();
  function dog(){
   const row=add('div','','dog');
   const img=add('img','','',row);img.alt='Lucky';img.src=faceURL;
   const info=add('div','','',row);
   add('strong',t('Lucky · 唐狗','Lucky · Mixed breed'),'',info);
   add('div',t('油尖旺 · ','Yau Tsim Mong · ')+report.area+' · '+report.seen,'',info);
   add('div',report.note,'',info);
  }
  if(stage===0){
   dog();
   const label=add('label','','agree'),box=add('input','','',label);
   box.type='checkbox';box.autocomplete='off';box.checked=false;
   add('span',t('同時在 8TSUN8 官網發佈尋狗啟事','Also post on the 8TSUN8 website'),'',label);
   add('p',t('正式刊登後，訪客可看到走失資訊及主人電話。即使無法靠近 Lucky，也能提供線索。','A real listing shows the alert and owner’s phone number. People can report a sighting even from a distance.'));
   const publish=action(t('模擬刊登並預覽','Simulate posting'),()=>{if(box.checked)go(1)});
   publish.disabled=true;box.onchange=()=>publish.disabled=!box.checked;
   action(t('暫不刊登，查看拾獲者畫面','Skip and see finder view'),()=>show(0),'minor');
  }else if(stage===1){
   add('div',t('尋找走失毛孩  /  已刊登（示範）','Lost Pets  /  Listed (demo)'),'status');
   dog();add('p',t('主人電話 · 1234 5678（示範）','Owner · 1234 5678 (sample)'));
   action(t('以路人身份上報線索 →','Report as a passer-by →'),()=>go(2));
   action(t('以主人身份查看線索（0）','Owner’s inbox (0)'),()=>go(4),'minor');
  }else if(stage===2){
   const field=(label,value,type,limit)=>{
    const wrap=add('label',label),input=add('input','','',wrap);
    input.type=type;input.value=value;input.maxLength=limit;input.autocomplete='off';return input;
   };
   const where=field(t('目擊地點','Where'),place||t('九龍公園東門','Kowloon Park, east gate'),'text',80);
   const when=field(t('目擊時間','Time'),time||'15:45','time',5);
   const msg=field(t('補充說明（選填）','Note (optional)'),note||t('牠正往噴水池方向走。','Heading towards the fountain.'),'text',160);
   const upload=add('label',t('加入相片（選填，僅在本頁預覽）','Add photo (optional, stays on this page)'));
   const file=add('input','','',upload);file.type='file';file.accept='image/jpeg,image/png,image/webp';
   const photo=add('img','','shot');photo.hidden=!shot;if(shot)photo.src=shot;
   const error=add('div','','error');error.setAttribute('role','alert');
   file.onchange=()=>{
    const f=file.files[0];if(!f)return;
    if(shot)URL.revokeObjectURL(shot);shot='';photo.hidden=true;
    if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>10485760){
     file.value='';error.textContent=t('請選擇 10 MB 以內的 JPG、PNG 或 WebP。','Choose JPG, PNG or WebP up to 10 MB.');return;
    }
    error.textContent='';photo.src=shot=URL.createObjectURL(f);photo.hidden=false;
   };
   action(t('模擬送出線索','Send sample sighting'),()=>{
    if(!where.value.trim()||!when.value){error.textContent=t('請填寫目擊地點及時間。','Enter a location and time.');return}
    place=where.value.trim();time=when.value;note=msg.value.trim();go(3);
   });
  }else if(stage===3){
   add('p',t('示範完成後不會保留資料。現在換到主人畫面，看看剛才的線索。','Switch to the owner’s view to see the report. Nothing is saved after the demo.'));
   action(t('切換至主人畫面 · 1 則新線索','View as owner · 1 new sighting'),()=>go(4));
  }else if(stage===4){
   if(place){
    add('strong',time+' · '+place);if(note)add('p',note);
    if(shot){const img=add('img','','shot');img.src=shot;img.alt=t('目擊相片','Sighting photo')}
    add('p',t('假設你已在附近找到 Lucky，現在可以撤下啟事。','Imagine you found Lucky nearby. You can now take down the alert.'));
   }else{
    add('p',t('暫時沒有線索。','No sightings yet.'));
    action(t('返回啟事，試試上報線索','Return and report a sighting'),()=>go(1),'minor');
   }
   action(t('已找回 Lucky','Lucky is home'),()=>go(5));
  }else if(stage===5){
   add('p',t('確認後會關閉走失模式，並從官網撤下尋狗啟事。已分享的海報需自行移除。','This turns off Lost Mode and removes the listing. Remove any posters you shared separately.'));
   action(t('確認找回並下架','Confirm and remove listing'),()=>{clearCase();active=false;go(6)});
   action(t('繼續尋找','Keep looking'),()=>go(4),'minor');
  }else{
   add('div',t('✓ 走失模式已關閉 · 官網啟事已下架','✓ Lost Mode off · Listing removed'),'status');
   action(t('查看恢復正常的檔案','See the normal profile'),()=>show(0));
   action(t('重新體驗','Try again'),openCase,'minor');
  }
  add('div',t('僅供示範，不會真正刊登、上傳或發送通知。','Demo only. No real posts, uploads or notifications.'),'hint');
  panel.focus({preventScroll:true});
 }
 function openDemo(on){
  clearCase();
  active=on;
  win.innerHTML='<div class="luckyTop"><button type="button" class="tagClose" aria-label="'+t('關閉','Close')+'">×</button><small>'+t('示範 · 樣本資料','DEMO · SAMPLE DATA')+'</small><h2 id="luckyTitle">Lucky</h2><button type="button" role="switch" class="luckySwitch"><span>'+t('走失模式','Lost Mode')+'</span><i aria-hidden="true"></i></button><div class="luckyTabs"></div></div><div class="luckyContent"></div>';
  win.querySelector('.tagClose').onclick=()=>win.close();
  const toggle=win.querySelector('.luckySwitch');
  toggle.onclick=()=>{if(active){clearCase();active=false;show(0)}else openCase()};
  const tabs=win.querySelector('.luckyTabs');
  [t('拾獲者畫面','Finder view'),t('生成海報','Make poster'),t('檔案二維碼','Profile QR'),t('尋狗啟事','Lost alert')].forEach((name,i)=>{
    const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=()=>i===3&&!active&&stage!==6?openCase():show(i);tabs.append(b);
  });
  win.showModal();scheduleGuide();show(0);
 }
 win.onclose=()=>{clearCase();version++;win.replaceChildren()};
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
  if(index===3){walk(body);return}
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
  const entry=document.createElement('button');entry.type='button';entry.className='walkEntry';
  entry.textContent=active?(stage?t('繼續尋狗啟事示範 →','Continue lost alert demo →'):t('模擬在官網刊登尋狗啟事 →','Try posting a lost alert →')):t('體驗刊登、上報與找回 →','Try posting, reporting & finding Lucky →');
  entry.onclick=()=>active?show(3):openCase();body.prepend(entry);
 }
 async function art(poster,url,details){
   const petName='Lucky',demo=true,photo=()=>faceURL,showPhone=false;
   const __CANVAS__
   return canvas.toDataURL('image/png');
 }
 const view=tsunHomeEntry.searchParams.get('show');
 if(!directTagDesign&&['lucky-profile','lucky-lost'].includes(view))window.addEventListener('load',()=>openDemo(view==='lucky-lost'),{once:true});
})();