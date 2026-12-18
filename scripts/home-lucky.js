(()=>{
 const card=document.createElement('section'),win=document.createElement('div');
 card.id='luckyTry';win.id='luckyView';card.translate=false;
 const eyebrow=document.createElement('small'),heading=document.createElement('h2');
 heading.id='luckyTitle';card.setAttribute('aria-labelledby',heading.id);
 card.append(eyebrow,heading,win);demo.querySelector('.lt-show').after(card);
 const english=()=>document.documentElement.lang.startsWith('en');
 const t=(zh,en)=>english()?en:zh;
 const letters=/*__LETTERS__*/{};
 let instagram=false,active=false,listed=false,version=0,ready,stage='intro',imageKey='',imageJob;
 const view=tsunHomeEntry.searchParams.get('show');
 function sampleReport(){
  return {area:t('九龍公園','Kowloon Park'),seen:'15:30',
   note:t('牠有點膽小，請別追牠。','Lucky is shy. Please don’t chase him.')};
 }
 function go(next){
  stage=next;render();
  const panel=win.querySelector('.lWalk');
  panel.focus({preventScroll:true});
  if(win.getBoundingClientRect().top<74)win.scrollIntoView({block:'start'});
 }
 function mountInline(){
  eyebrow.textContent=t('走失模式 · Lucky 的故事','LOST MODE · LUCKY’S STORY');
  heading.textContent=t('Lucky 走失了，你會怎樣收到消息？','How would you hear about Lucky?');
  render();
 }
 function render(){
  const id=++version,en=english(),lang=en?'en':'zh-Hant',report=sampleReport();
  const panel=document.createElement('section');
  panel.className='lWalk';panel.tabIndex=-1;
  win.replaceChildren(panel);
  const add=(tag,text='',cls='',parent=panel)=>{
   const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;
  };
  const action=(label,fn,cls='primary',parent=panel)=>{
   const b=add('button',label,cls,parent);b.type='button';b.onclick=fn;return b;
  };
  const summary=report.area+' · '+report.seen;
  const title=msg=>{panel.setAttribute('aria-label',msg);add('h3',msg)};
  const restart=()=>{instagram=active=listed=false;go('intro')};
  const row=(n,name,copy)=>{
   const el=add('div','','storyRow');
   add('span',n,'num',el);
   const body=add('div','','',el);
   add('strong',name,'',body);add('div',copy,'',body);
  };
  const info=msg=>add('p',msg);
  const hint=msg=>add('div',msg,'hint');
  const minor=(label,fn)=>action(label,fn,'minor');
  const previous=(dest,label=t('返回','Back'))=>minor('‹ '+label,()=>go(dest));
  function dog(parent=panel,compact=false){
   const row=add(parent.tagName==='BUTTON'?'span':'div','',compact?'dog compactDog':'dog',parent);
   const img=add('img','','',row);img.alt='';img.src=faceURL;
   const info=add('span','','dogInfo',row);
   add('strong',t('Lucky · 唐狗','Lucky · Mixed breed'),'',info);
   if(compact)add('span',t('走失模式','Lost Mode'),'',info);
   else{
    if(summary)add('span',summary,'',info);
    if(report.note)add('span',report.note,'',info);
   }
   return row;
  }
  function showPoster(parent){
   const frame=add('div','','printPreview',parent);
   const img=add('img','','samplePrint',frame);img.alt=t('Lucky 尋狗海報示範','Lucky sample poster');img.hidden=true;
   const status=add('div',t('正在生成海報…','Preparing the poster…'),'hint',frame);
   // This reusable demo link never transmits the visitor's typed details.
   const url=location.origin+'/?lang='+lang+'&show=lucky-alert';
   const key=JSON.stringify([url,report]);
   if(key!==imageKey){
    imageKey=key;imageJob=loadQR().then(()=>art(true,url,report));
   }
   imageJob.then(src=>{
    if(id!==version)return;
    img.src=src;img.hidden=false;status.remove();
   }).catch(()=>{
    if(id!==version||!status.isConnected)return;
    imageKey='';ready=null;status.textContent=t('海報未能載入。','Poster unavailable.');
    action(t('重試','Retry'),render,'minor',frame);
   });
  }
  if(stage==='intro'){
   panel.setAttribute('aria-label',heading.textContent);
   row('1',t('有人掃描 Lucky 的名牌','Someone scans Lucky’s tag'),t('打開 NFC 檔案，你就會收到電郵。對方還可致電或分享位置。','You get an email when the profile opens. They can call you or share their location.'));
   row('2',t('路人只在遠處見過 Lucky','Someone spots Lucky from afar'),t('路人從啟事提交線索，你就會收到電郵。相片可選填。','A witness sends a sighting through your notice. That’s when you get an email.'));
   action(t('看看路人怎樣把相片傳給你 →','See how a photo reaches you →'),()=>go('edit'));
  }else if(stage==='edit'){
   title(t('先開啟走失模式','Turn on Lost Mode'));
   info(t('登入「管理 NFC 檔案」，選 Lucky，點「開啟」，填寫走失資料。','Sign in to Manage NFC Profile, select Lucky, tap Turn on and add the last known details.'));
   dog();
   const label=add('label','','agree'),box=add('input','','',label);
   box.type='checkbox';box.checked=listed;box.onchange=()=>{listed=box.checked};
   add('span',t('同時在官網刊登尋狗啟事','Also list Lucky on the website'),'',label);
   const igLabel=add('label','','agree'),ig=add('input','','',igLabel);
   ig.type='checkbox';ig.checked=instagram;ig.onchange=()=>{instagram=ig.checked};
   add('span',t('申請官方 Instagram 協助發布','Request an official Instagram post'),'',igLabel);
   hint(t('兩項均為自選。公開後訪客可查看電話。Instagram 需先審核。','Both are optional. Public notices reveal your phone number. Instagram requests require review.'));
   action(t('確認開啟走失模式 →','Turn on Lost Mode →'),()=>{active=true;go('poster')});
   previous('intro');
  }else if(stage==='poster'){
   title(t('你可以自行分享海報','Share the poster yourself'));
   if(listed)add('div',t('✓ 官網已刊登','✓ Listed on the website'),'phase');
   if(instagram)add('div',t('Instagram · 已申請，待審核','Instagram · Pending review'),'phase');
   showPoster(panel);
   info(t('點「分享海報」傳到 WhatsApp、Facebook 或 Instagram，也可儲存圖片再發布。','Share to WhatsApp, Facebook or Instagram, or save the poster and post it yourself.'));
   action(t('模擬分享給街坊 →','Simulate sharing locally →'),()=>go('story'));
   previous('edit');
  }else if(stage==='story'){
   title(t('一位路人認出了 Lucky','A neighbour recognises Lucky'));
   row('1',t('15:45 · 九龍公園東門','15:45 · Kowloon Park, East Gate'),t('路人遠遠拍到 Lucky，沒法靠近掃名牌。','They take a photo from a distance, too far away to scan the tag.'));
   row('2',t('在群組看見你分享的海報','They see your poster in the group'),t('路人掃海報或點連結打開啟事。此時你還未收到電郵。','They scan the poster or open the link. No email is sent yet.'));
   row('3',t('路人點「我見過牠」','They tap “I’ve spotted this dog”'),t('附上相片、地點和時間，按「提交線索」。這時系統才會發電郵給你。','They add the photo, place and time. Tapping Send sighting triggers your email.'));
   action(t('查看你收到的電郵 →','Open your email →'),()=>go('mail'));
   previous('poster');
  }else if(stage==='mail'){
   panel.setAttribute('aria-label',t('目擊線索電郵示範','Sample sighting email'));
   const mail=add('div','','storyMail');
   mail.innerHTML=letters[lang];
   mail.querySelector('a').onclick=e=>{e.preventDefault();go('tip')};
   previous('story');
  }else if(stage==='tip'){
   title(t('登入後 · 線索與地圖','After sign-in · Tips & map'));
   const media=add('div','','storyMedia');
   const scene=add('div','','storyScene',media);
   const img=add('img','','',scene);img.alt='Lucky';img.src=faceURL;
   add('span',t('目擊相片示意圖','Photo illustration'),'',scene);
   const map=add('div','','storyScene storyMap',media);
   add('i','','storyPin',map);
   add('span',t('地圖示意圖','Sample map'),'',map);
   add('strong',t('15:45 · 九龍公園東門','15:45 · Kowloon Park, East Gate'));
   info(t('「牠正往東門走，看起來有點害怕。」','“Lucky was heading towards the east gate. He looked scared.”'));
   hint(t('只有路人標記了位置，地圖才會顯示定位點。','A pin appears only if the witness shared a location.'));
   action(t('我已找回 Lucky →','I found Lucky →'),()=>go('home'));
   previous('mail');
  }else if(stage==='home'){
   title(t('Lucky 平安回家了！','Lucky is home safe!'));
   const img=add('img','','safeDog');img.src=faceURL;img.alt='Lucky';
   info(listed?t('確認找回後，官網啟事已下架。海報連結會顯示 Lucky 已回家。','The listing is removed. The poster link now says Lucky is home.'):t('走失模式已關閉。海報連結會顯示 Lucky 已回家，停止接收線索。','Lost Mode is off. The poster link now says Lucky is home and stops accepting reports.'));
   if(instagram)hint(t('申請已結束。如已發布，團隊會手動撤下官方 Instagram 帖文。','Request closed. Our team manually removes any official Instagram post.'));
   action(t('再看一次','Replay'),restart);
  }else if(stage==='finder'){
   title(t('掃描名牌後的畫面','After a tag scan'));
   renderFinder(add('div','','finderBody'),report,lang,en);
   minor(t('返回示範','Back to demo'),restart);
  }
  if(stage!=='intro')hint(t('僅供示範，不會刊登、分享或發送電郵。','Demo only. Nothing is published, shared or emailed.'));
 }
 function loadQR(){
   if(!ready)ready=new Promise((ok,fail)=>{
    const script=document.createElement('script');script.src='/pet-qr.js';script.onload=ok;script.onerror=()=>{ready=null;fail()};document.head.append(script);
   });
   return ready;
 }
 function renderFinder(body,report,lang,en){
  const pet={profile_language:lang,pet_name:'Lucky',photo_data:faceURL,base_variant:'pink3',breed:t('唐狗','Mixed breed'),gender:'male',coat_marks:t('紅棕色','Red-brown')};
  const root=renderScanPreview(body,pet,{sample:true});
  const finderStyle=document.createElement('style');
  finderStyle.textContent=`
   :host{display:block;contain:layout;overflow-wrap:anywhere}
   .luckyAlert{padding:10px!important}
   .luckyAlert>.card{margin:0;padding:0;background:transparent;box-shadow:none}
   .luckyAlert .lost-banner{margin:0;padding:12px 14px;border-radius:14px;border-width:1px}
   .luckyAlert .lb-title{font-size:18px!important}
   .luckyAlert .lb-sub{font-size:14px!important;line-height:1.4!important;margin:5px 0!important}
   .lost-banner #lostAction,.lost-banner #share-scan button{
    min-height:44px;padding:10px 6px;font-size:14px;line-height:1.35;box-shadow:none;
    border-radius:11px;display:flex;align-items:center;justify-content:center;
   }
   .lost-banner #lostAction,.lost-banner #share-scan{margin-top:7px}
   .scan-body .hero{padding:18px 12px 54px;border-radius:0 0 22px 22px}
   .scan-body .luckyAlert+.hero{padding-bottom:16px}
   :host([data-pet-palette]) .scan-body .hero{background:linear-gradient(var(--pet-accent) 7px,var(--pet-primary) 7px)}
   .hero .badge-qr{margin-bottom:8px;font-size:11px;padding:4px 9px}
   .hero .avatar{width:76px;height:76px;margin:0 auto 6px;border:0;box-shadow:none;background:transparent;overflow:visible}
   .hero .avatar #avatarImage{object-fit:contain;border-radius:0}
   .hero #heroTitle{font-size:19px;line-height:1.35}
   .hero .tags{margin-top:4px}
   .wrap .section{margin-top:14px}
  `;
  root.append(finderStyle);
  if(active){
   const banner=root.querySelector('.lost-banner'),hero=root.querySelector('header.hero')||root.querySelector('.hero');
   const title=banner.querySelector('.lb-title'),sub=banner.querySelector('.lb-sub');
   const card=banner.closest('.card'),demo=true;
   let alertPanel;
   const placeholder=document.createComment('demo');
   __ALERT__
   // The alert now precedes the hero. Remove the profile's overlapping card offset.
   alertPanel.classList.add('luckyAlert');
   sub.textContent=[[report.area,report.seen].filter(Boolean).join(' · '),report.note,t('僅供示範','Demo only')].filter(Boolean).join('\n');
  }
 }
 async function art(poster,url,details){
   const petName='Lucky',demo=true,photo=()=>faceURL,showPhone=false;
   const __CANVAS__
   return canvas.toDataURL('image/png');
 }
 if(view==='lucky-alert')stage='story';
 if(view==='lucky-mail')stage='mail';
 if(view==='lucky-tip')stage='tip';
 if(view==='lucky-lost'||view==='lucky-profile'){active=view==='lucky-lost';stage='finder'}
 mountInline();
 window.addEventListener('tsun-language-change',mountInline);
 if(!directTagDesign&&['lucky-profile','lucky-lost','lost-guide','lucky-alert','lucky-mail','lucky-tip'].includes(view))
  window.addEventListener('load',()=>requestAnimationFrame(()=>card.scrollIntoView({block:'start'})),{once:true});
})();