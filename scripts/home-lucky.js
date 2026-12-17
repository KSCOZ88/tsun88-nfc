(()=>{
 const card=document.createElement('section'),win=document.createElement('div');
 card.id='luckyTry';win.id='luckyView';card.translate=false;
 const eyebrow=document.createElement('small'),heading=document.createElement('h2');
 heading.id='luckyTitle';card.setAttribute('aria-labelledby',heading.id);
 card.append(eyebrow,heading,win);demo.querySelector('.lt-show').after(card);
 const english=()=>document.documentElement.lang.startsWith('en');
 const t=(zh,en)=>english()?en:zh;
 let active=false,version=0,ready,current=-1;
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
  const titles=[t('在官網發佈尋狗啟事','Post a lost dog alert'),t('Lucky 的尋狗啟事已刊登！','Lucky’s alert is live!'),t('我見過 Lucky','I spotted Lucky'),t('線索已送達主人','Sighting sent to the owner'),t('主人收到的線索','Owner’s inbox'),t('確認已找回 Lucky？','Is Lucky home safe?'),t('Lucky 已回家','Lucky is home')];
  const scenes={
   directory:t('尋找走失毛孩','Lost Pets'),
   shared:t('朋友傳來一則尋狗啟事','A friend shared an alert'),
   poster:t('路上看到 Lucky 的海報','You see Lucky’s poster'),
   detail:t('你見過 Lucky 嗎？','Have you seen Lucky?')
  };
  const step=scenes[stage]?2:[1,1,2,2,3,4,4][stage];
  const head=add('div',step+' / 4  ·  '+[t('主人刊登','Post'),t('路人上報','Report'),t('主人查看','Review'),t('找回下架','Remove')][step-1],'phase');
  const track=add('div','','track');
  for(let i=1;i<=4;i++)add('span','',i<=step?'done':'',track);
  const title=add('h3',scenes[stage]||titles[stage]);panel.setAttribute('aria-label',title.textContent);
  const report=sampleReport();
  function dog(parent=panel){
   const row=add('div','','dog',parent);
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
   add('p',t('換作路人，你會怎樣看到這則啟事？選一種方式試試。','See how someone might find Lucky’s alert. Choose a way to try it.'));
   const route=(key,name,example)=>{
    const b=action('',()=>go(key),'route');
    const group=add('span','','',b);
    add('strong',name,'',group);
    add('span',example,'',group);
    add('span','›','next',b).setAttribute('aria-hidden','true');
   };
   route('directory',t('8TSUN8 官網','8TSUN8 website'),t('在「尋找走失毛孩」按地區查看','Browse Lost Pets by district'));
   route('shared',t('朋友分享的連結','Shared link'),t('從 WhatsApp、Instagram 或 Facebook 打開','Open from WhatsApp, Instagram or Facebook'));
   route('poster',t('尋狗海報二維碼','Poster QR code'),t('用手機掃描街上的海報','Scan a poster with your phone'));
   action(t('以主人身份查看線索（0）','Owner’s inbox (0)'),()=>go(4),'minor');
  }else if(scenes[stage]){
   if(stage==='directory'){
    add('div',t('8TSUN8 官網 · 油尖旺區（示範）','8TSUN8 · Yau Tsim Mong (demo)'),'status');
    add('p',t('你剛在九龍公園看見一隻狗，牠像不像這隻？','You just saw a dog in Kowloon Park. Could this be the one?'));
    const item=action('',()=>go('detail'),'listing');
    dog(item);add('span',t('查看詳情及提供線索 →','View & report →'),'',item);
   }else if(stage==='shared'){
    const chat=add('div','','sharedCard');
    add('strong',t('WhatsApp · 朋友訊息（示範）','WhatsApp · Sample message'),'',chat);
    add('p',t('「你剛才不是在九龍公園嗎？幫忙看看有沒有見過 Lucky？」','“Weren’t you just at Kowloon Park? Did you see Lucky?”'),'',chat);
    const link=action('',()=>go('detail'),'listing');
    add('span',t('8TSUN8 · Lucky 的尋狗啟事 ↗','8TSUN8 · Lucky’s lost dog alert ↗'),'',link);
   }else if(stage==='poster'){
    const image=add('img','','samplePrint');
    image.alt=t('Lucky 尋狗海報示範','Sample Lucky poster');
    const id=version;
    const url=location.origin+'/?lang='+(english()?'en':'zh-Hant')+'&show=lucky-alert';
    loadQR().then(()=>art(true,url,report)).then(src=>{if(id===version)image.src=src}).catch(()=>{image.hidden=true});
    add('p',t('掃描海報上的二維碼就能打開啟事。在這裡可以直接模擬掃描。','Scanning the code opens the alert. Try it here without using your camera.'));
    action(t('模擬掃碼查看啟事 →','Simulate scanning the code →'),()=>go('detail'));
   }else{
    dog();
    add('p',t('主人電話 · 1234 5678（示範）','Owner · 1234 5678 (sample)'));
    add('p',t('即使只在遠處見過 Lucky，也可以告訴主人你在哪裡、何時見到牠。','Even a glimpse can help. Tell the owner where and when you saw Lucky.'));
    action(t('我見過 Lucky，提供線索 →','I saw Lucky · Report a sighting →'),()=>go(2));
   }
   action(t('試試其他方式','Try another way'),()=>go(1),'minor');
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
    action(t('返回啟事，試試上報線索','Return and report a sighting'),()=>go('detail'),'minor');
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
  if(win.contains(document.activeElement)||document.activeElement===document.body&&body.getBoundingClientRect().top<0){
   panel.focus({preventScroll:true});
   if(body.getBoundingClientRect().top<80)win.scrollIntoView({block:'start'});
  }
 }
 function mountInline(){
  eyebrow.textContent=t('走失模式 · 互動示範','LOST MODE · INTERACTIVE DEMO');
  heading.innerHTML=t('希望永遠用不上，<br>但我們為你準備好了。','We hope you’ll never need it.<br>But it’s here if you do.');
  win.innerHTML='<div class="luckyTop"><button type="button" role="switch" class="luckySwitch"><img width="62" height="62" alt=""><span><strong>Lucky</strong><span>'+t('走失模式','Lost Mode')+'</span></span><i aria-hidden="true"></i></button><div class="luckyTabs"></div></div><div class="luckyContent"></div>';
  win.querySelector('img').src=faceURL;
  const toggle=win.querySelector('.luckySwitch');
  toggle.onclick=()=>{if(active){clearCase();active=false;show(-1)}else openCase()};
  const tabs=win.querySelector('.luckyTabs');
  const names=[t('拾獲者畫面','Finder view'),t('生成海報','Make poster'),t('檔案二維碼','Profile QR'),t('尋狗啟事','Lost alert')];
  for(const i of [3,0,1,2]){
   const b=document.createElement('button');b.type='button';b.textContent=names[i];b.dataset.page=i;
   b.onclick=()=>i===3&&!active&&stage!==6?openCase():show(i);tabs.append(b);
  }
  show(current);
 }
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
  current=index;
  const tabs=win.querySelector('.luckyTabs');
  tabs.hidden=index<0;
  for(const b of tabs.children)b.setAttribute('aria-pressed',String(index===Number(b.dataset.page)));
  if(index<0){
   const hint=document.createElement('p');
   hint.textContent=t('打開開關，試試發佈尋狗啟事、接收線索和找回 Lucky。','Switch on Lost Mode to post an alert, receive a sighting and bring Lucky home.');
   body.replaceChildren(hint);return;
  }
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
    if(index===1){
     const save=document.createElement('a');save.href=src;save.download='Lucky-demo.png';
     save.textContent=t('儲存示範海報','Save demo poster');body.append(save);
     if(navigator.canShare&&navigator.share){
      const bytes=Uint8Array.from(atob(src.split(',')[1]),c=>c.charCodeAt(0));
      const files=[new File([bytes],save.download,{type:'image/png'})];
      if(navigator.canShare({files})){
       const share=document.createElement('button');share.type='button';share.textContent=t('分享示範海報','Share demo poster');
       share.onclick=()=>navigator.share({files}).catch(err=>{if(err.name!=='AbortError')note.textContent=t('請先儲存海報再分享。','Save the poster to share it.')});
       body.prepend(share);
      }
     }
    }
   }).catch(()=>{if(version===id)body.textContent=t('無法製作，請點選重試。','Could not create image. Tap the tab to retry.')});
   return;
  }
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
   sub.textContent=[report.area+' · '+report.seen,report.note,t('僅供示範','Demo only')].join('\n');
  }

 }
 async function art(poster,url,details){
   const petName='Lucky',demo=true,photo=()=>faceURL,showPhone=false;
   const __CANVAS__
   return canvas.toDataURL('image/png');
 }
 const view=tsunHomeEntry.searchParams.get('show');
 if(view==='lucky-alert'){active=true;current=3;stage='detail'}
 if(view==='lucky-lost'||view==='lucky-profile'){active=view==='lucky-lost';current=0}
 mountInline();
 window.addEventListener('tsun-language-change',mountInline);
 if(!directTagDesign&&['lucky-profile','lucky-lost','lost-guide','lucky-alert'].includes(view))
  window.addEventListener('load',()=>requestAnimationFrame(()=>card.scrollIntoView({block:'start'})),{once:true});
})();