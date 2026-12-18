(()=>{
 const card=document.createElement('section'),win=document.createElement('div');
 card.id='luckyTry';win.id='luckyView';card.translate=false;
 const eyebrow=document.createElement('small'),heading=document.createElement('h2');
 heading.id='luckyTitle';card.setAttribute('aria-labelledby',heading.id);
 card.append(eyebrow,heading,win);demo.querySelector('.lt-show').after(card);
 const english=()=>document.documentElement.lang.startsWith('en');
 const t=(zh,en)=>english()?en:zh;
 const districts=/*__REGIONS__*/[];
 /*__PICKER__*/
 const view=tsunHomeEntry.searchParams.get('show');
 let active=false,version=0,ready,stage='intro',back='intro';
 let ownerStage='intro',visitorStage='detail';
 let listed=false,district='',shot='',place='',time='',note='',wasPublic=false;
 let draft={},before={},tip={},imageKey='',imageJob;
 function reset(){
  if(shot)URL.revokeObjectURL(shot);
  active=listed=wasPublic=false;district=shot=place=time=note=imageKey='';
  draft={};before={};tip={};imageJob=null;ownerStage='intro';visitorStage='detail';back='intro';
 }
 function sampleReport(){
  return {area:draft.area??t('九龍公園','Kowloon Park'),seen:draft.seen??'15:30',
   note:draft.note??t('牠有點膽小，請別追牠。','Lucky is shy. Please don’t chase him.')};
 }
 function region(){
  const row=districts.find(d=>d[0]===district);
  return listed&&row?row[english()?2:1]:'';
 }
 function go(next){
  stage=next;render();
  const panel=win.querySelector('.lWalk');
  panel.focus({preventScroll:true});
  if(win.getBoundingClientRect().top<74)win.scrollIntoView({block:'start'});
 }
 function side(next){back=stage;go(next)}
 function mountInline(){
  eyebrow.textContent=t('走失模式 · 互動示範','LOST MODE · INTERACTIVE DEMO');
  heading.innerHTML=t('希望永遠用不上，<br>但我們為你準備好了。','We hope you’ll never need it.<br>But it’s here if you do.');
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
  const visitor=['detail','report','sent','closed'].includes(stage);
  const role=stage==='finder'?'finder':visitor?'neighbour':'owner';
  const roleLabel=visitor?t('路人','Witness'):role==='finder'?t('拾獲者','Finder'):t('主人','Owner');
  if(stage!=='finder'){
   if(visitor)visitorStage=stage;else ownerStage=stage;
   const tabs=add('div','','roleTabs');
   for(const [label,dest,on] of [[t('我是主人','I’m the owner'),ownerStage,!visitor],[t('我見過 Lucky','I saw Lucky'),visitorStage,visitor]]){
    const b=action(label,()=>{if(!on)go(dest)},'roleChoice',tabs);
    b.setAttribute('aria-pressed',String(on));
   }
  }
  const step=({intro:1,edit:1,live:2,poster:2,link:2,inbox:3,confirm:3,home:3,detail:1,report:2,sent:2})[stage];
  const titles={
   intro:t('開啟走失模式','Turn on Lost Mode'),
   edit:t('最後在哪裡見到 Lucky？','Where was Lucky last seen?'),
   live:listed?t('已在「尋找走失毛孩」刊登','Listed in Lost Pets'):t('走失模式已開啟，未在官網刊登','Lost Mode on · Not listed'),
   poster:t('把海報傳給附近的街坊','Share the poster with neighbours'),
   link:t('分享尋狗資訊','Share alert'),
   detail:t('Lucky 的尋狗啟事','Lucky’s lost dog notice'),
   report:t('在哪裡見過 Lucky？','Where did you see Lucky?'),
   sent:t('線索已送出（示範）','Report sent (demo)'),
   inbox:t('線索與地圖','Tips & map'),
   confirm:t('確認已找回 Lucky？','Is Lucky home safe?'),
   home:t('Lucky 已平安回家！','Lucky is home safe!'),
   closed:t('Lucky 已平安回家！','Lucky is home safe!'),
   finder:t('拾獲者掃描名牌後','When someone scans the tag'),
   profile:t('檔案二維碼','Profile QR')
  };
  if(step){
   const track=add('div','','track');
   for(let n=1;n<=(visitor?2:3);n++)add('span','',n<=step?'done':'',track);
  }
  const title=add('h3',titles[stage]);panel.setAttribute('aria-label',roleLabel+' · '+title.textContent);
  const summary=[region(),report.area,report.seen].filter(Boolean).join(' · ');
  const info=msg=>add('p',msg);
  const hint=msg=>add('div',msg,'hint');
  const minor=(label,fn)=>action(label,fn,'minor');
  const previous=(dest,label=t('返回','Back'))=>minor('‹ '+label,()=>go(dest));
  const clean=()=>{reset();go('intro')};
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
  function field(parent,label,value,type,limit,onInput){
   const wrap=add('label',label,'',parent),input=add('input','','',wrap);
   input.type=type;input.value=value;input.maxLength=limit;input.autocomplete='off';
   input.oninput=()=>onInput(input.value);return input;
  }
  function result(text){
   add('div',text,'receipt');
  }
  function showPoster(parent,canSave){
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
    if(canSave){
     const save=add('a',t('儲存示範海報','Save demo poster'),'saveDemo',frame);
     save.href=src;save.download='Lucky-demo.png';
     if(navigator.canShare&&navigator.share){
      const bytes=Uint8Array.from(atob(src.split(',')[1]),ch=>ch.charCodeAt(0));
      const files=[new File([bytes],save.download,{type:'image/png'})];
      if(navigator.canShare({files}))action(t('分享圖片（系統）','Share image…'),()=>{
       navigator.share({files}).catch(e=>{if(e.name!=='AbortError')save.focus()});
      },'saveDemo',frame);
     }
    }
   }).catch(()=>{
    if(id!==version||!status.isConnected)return;
    imageKey='';ready=null;status.textContent=t('海報未能載入。','Poster unavailable.');
    action(t('重試','Retry'),render,'minor',frame);
   });
  }
  if(stage==='intro'){
   info(t('登入「管理 NFC 檔案」，選擇 Lucky，點「開啟」。','Sign in to Manage NFC Profile, select Lucky and tap Turn on.'));
   const row=dog(panel,true);
   action(t('開啟','Turn on'),()=>go('edit'),'turnOn',row);
   hint(t('試試刊登啟事、分享海報和查看線索。','Practise posting, sharing and checking tips.'));
  }else if(stage==='edit'){
   hint(t('可修改示例。請勿填寫住址或私人資料。','Try editing these examples. Leave out personal details.'));
   const fields=add('div','','lastSeen');
   const area=field(fields,t('城市及最後出現地點','City and landmark'),report.area,'text',48,v=>draft.area=v);
   const seen=field(fields,t('當地時間','Local time'),report.seen,'time',5,v=>draft.seen=v);
   const message=field(panel,t('給拾獲者的留言','Message to finder'),report.note,'text',90,v=>draft.note=v);
   const block=add('div','','consentBox');
   const label=add('label','','agree',block),box=add('input','','',label);
   box.type='checkbox';box.autocomplete='off';box.checked=listed;
   add('span',t('同時在 8TSUN8 官網發佈尋狗啟事','Also post on the 8TSUN8 website'),'',label);
   const explain=add('div','','smallCopy',block);
   const row=add('div','','',block);
   const error=add('div','','error');error.setAttribute('role','alert');
   if(!district&&draft.area===undefined)district='yau-tsim-mong';
   const select=regionPicker(row,districts,t,district,id=>{
    district=id;error.textContent='';
    if(draft.area===undefined&&id&&id!=='yau-tsim-mong'&&id!=='geo-HK'){
     area.value=draft.area='';area.placeholder=t('城市、街道或地標','City, street or landmark');
    }
   });
   const refresh=()=>{
    row.hidden=!box.checked;error.textContent='';
    explain.textContent=box.checked?t('訪客可查看啟事及主人電話。','Visitors can see the alert and your phone number.'):t('不勾選也可分享海報或連結。','You can still share a poster or link.');
   };
   box.onchange=()=>{listed=box.checked;refresh()};
   refresh();
   action(active?t('儲存求助資訊','Save alert'):t('確認開啟走失模式','Turn on lost mode'),()=>{
    if(box.checked&&!select.value){error.textContent=t('請選擇國家或地區。','Choose a country or region.');select.focus();return}
    if(box.checked&&!area.value.trim()){error.textContent=t('請填寫城市及地標。','Enter the city and landmark.');area.focus();return}
    listed=box.checked;if(!listed)district='';
    for(const [key,input] of Object.entries({area,seen,note:message})){
     if(input.value.trim()!==report[key])draft[key]=input.value.trim();
    }
    active=true;go('live');
   });
   hint(t('掃描名牌或打開連結的人可查看求助資料及電話。','Anyone with the tag or link can see your alert and phone number.'));
   if(active)minor(t('取消修改','Cancel changes'),()=>{listed=before.listed;district=before.district;draft=before.draft;go('live')});else minor(t('取消','Cancel'),clean);
  }else if(stage==='live'){
   dog();
   info(t('海報二維碼和分享連結都會打開這張啟事，讓路人提供線索。','The poster QR and shared link open this notice so people can send tips.'));
   action(t('尋狗海報 →','Lost dog poster →'),()=>go('poster'));
   const options=add('div','','quickLinks');
   action(t('分享尋狗資訊','Share alert'),()=>go('link'),'textLink',options);
   const more=add('details','','more');
   add('summary',t('其他操作','More options'),'',more);
   const extra=(label,fn)=>action(label,fn,'minor',more);
   extra(t('修改求助資訊','Edit alert'),()=>{before={listed,district,draft:{...draft}};go('edit')});
   extra(t('線索與地圖','Tips & map'),()=>go('inbox'));
   extra(t('檔案二維碼','Profile QR'),()=>side('profile'));
   extra(t('已找回','Found safe'),()=>side('confirm'));
  }else if(stage==='poster'){
   showPoster(panel,true);
   info(t('把海報分享到附近群組。路人掃碼就能提供線索。','Share the poster locally. Anyone can scan it to send a tip.'));
   action(t('模擬分享海報 →','Simulate sharing →'),()=>go('inbox'));
   hint(t('示範海報含試填文字，掃碼只顯示範例。','Scans open sample data only.'));
   previous('live',t('返回尋狗頁管理','Back to alert options'));
  }else if(stage==='link'){
   info(t('在檔案內點「分享尋狗資訊」，再選「分享文案及連結」或「複製連結」。收件人可直接開啟尋狗頁。','In the profile, tap Share alert, then Share text & link or Copy link. Recipients can open the alert directly.'));
   const preview=add('div','','sharedCard');
   add('strong',t('請幫忙留意 Lucky','Please look out for Lucky'),'',preview);
   add('div',summary,'',preview);add('div',report.note,'',preview);
   add('div',t('8TSUN8 · Lucky 的尋狗頁','8TSUN8 · Lucky’s alert'),'status',preview);
   action(t('模擬分享連結 →','Simulate sharing →'),()=>go('inbox'));
   previous('live');
  }else if(stage==='detail'){
   dog();
   info(t('從官網、分享連結或海報掃碼打開啟事。遠遠看見牠也能報告，不用靠近或掃狗牌。','Open the notice from the website, a shared link or a poster QR. No need to approach Lucky or scan his tag.'));
   action(t('提供目擊線索 →','Report a sighting →'),()=>go('report'));
  }else if(stage==='report'){
   const where=field(panel,t('目擊地點（城市、地標）','Where (city, landmark)'),tip.area??(report.area?report.area+t('附近',' (nearby)'):t('公園東門','Park entrance')),'text',48,v=>tip.area=v);
   const minutes=report.seen?Number(report.seen.slice(0,2))*60+Number(report.seen.slice(3,5))+15:945;
   const when=field(panel,t('目擊時間','Time'),tip.time??String(Math.floor(minutes/60)%24).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0'),'time',5,v=>tip.time=v);
   const more=add('details','','more');
   add('summary',t('補充方向或相片（選填）','Add direction or photo (optional)'),'',more);
   const msg=field(more,t('往哪個方向走？','Which way did Lucky go?'),tip.note??'','text',160,v=>tip.note=v);
   const upload=add('label',t('相片（只在本頁預覽）','Photo (local preview only)'),' ',more);
   const file=add('input','','',upload);file.type='file';file.accept='image/jpeg,image/png,image/webp';
   const photo=add('img','','shot',more);if(shot||tip.note)more.open=true;photo.hidden=!shot;if(shot)photo.src=shot;
   const error=add('div','','error');error.setAttribute('role','alert');
   file.onchange=()=>{
    const f=file.files[0];if(!f)return;
    if(shot)URL.revokeObjectURL(shot);shot='';photo.hidden=true;
    if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>10485760){
     file.value='';error.textContent=t('請選擇 10 MB 以內的 JPG、PNG 或 WebP。','Choose JPG, PNG or WebP up to 10 MB.');return;
    }
    error.textContent='';photo.src=shot=URL.createObjectURL(f);photo.hidden=false;
   };
   action(t('模擬送出線索','Send sample report'),()=>{
    if(!where.value.trim()||!when.value){error.textContent=t('請填寫目擊地點及時間。','Enter a location and time.');return}
    place=where.value.trim();time=when.value;note=msg.value.trim();go('sent');
   });
   previous('detail');
  }else if(stage==='sent'){
   result(t('謝謝你！主人會收到電郵提醒，登入後就能查看線索。','Thank you! The owner gets an email alert and can sign in to view your tip.'));
   minor(t('再提供一則線索','Report another sighting'),()=>{tip={};if(shot)URL.revokeObjectURL(shot);shot='';go('report')});
  }else if(stage==='inbox'){
   result(t('新電郵提醒 · 有人見過 Lucky','New email alert · Someone saw Lucky'));
   info(t('登入「管理 NFC 檔案」，點「線索與地圖」查看。','Open Tips & map in Manage NFC Profile.'));
   const entry=add('div','','sharedCard');
   add('strong',place?time+' · '+place:t('目擊線索（示例）','Sample sighting'),'',entry);
   if(!place)add('p',(report.area||t('公園','Park'))+t('附近，有人看見 Lucky 往東走。',' · Lucky was seen heading east.'),'',entry);
   if(place&&note)add('p',note,'',entry);
   if(place&&shot){const img=add('img','','shot',entry);img.src=shot;img.alt=t('目擊相片','Sighting photo')}
   info(t('確認 Lucky 已平安回家後，才點「已找回」。','Tap Found safe only when Lucky is home.'));
   action(t('已找回','Found safe'),()=>side('confirm'));
   previous('live',t('返回尋狗頁管理','Back to alert options'));
  }else if(stage==='confirm'){
   info(listed?t('確認後，官網會撤下啟事，尋狗頁會顯示 Lucky 已回家。','Confirming removes the listing and updates the alert page to say Lucky is home.'):t('確認後，走失模式會關閉，尋狗頁會顯示 Lucky 已回家。','This turns off Lost Mode and shows that Lucky is home on the alert page.'));
   action(t('確認已找回','Turn off lost mode'),()=>{const wasListed=listed;reset();visitorStage='closed';wasPublic=wasListed;go('home')});
   previous(back,t('繼續尋找','Keep looking'));
  }else if(stage==='home'){
   result(wasPublic?t('走失模式已關閉 · 官網啟事已下架','Lost Mode off · Listing removed'):t('走失模式已關閉 · 尋狗頁已更新','Lost Mode off · Alert updated'));
   info(t('再打開原連結或掃海報，街坊會看到平安消息。請自行撤下紙本海報，並在已分享的群組報平安。','The old link and poster code now show the good news. Take down printed posters and update the groups you shared with.'));
   action(t('重新體驗','Try again'),clean);
  }else if(stage==='closed'){
   info(t('主人已確認找回 Lucky，這張啟事已停止接收線索。','The owner confirmed Lucky is home. This alert is closed.'));
   action(t('重新體驗','Try again'),()=>{reset();go('detail')});
  }else if(stage==='finder'||stage==='profile'){
   previous(back,t('返回主人畫面','Back to owner'));
   const body=add('div','','finderBody');
   if(stage==='finder')renderFinder(body,report,lang,en);
   else{
    info(t('這個碼開啟 NFC 檔案。要讓街坊上報目擊線索，請分享尋狗海報上的二維碼。','This code opens the NFC profile. Share the poster QR for sighting reports.'));
    const url=location.origin+'/?lang='+lang+'&show='+(active?'lucky-lost':'lucky-profile');
    loadQR().then(()=>art(false,url,report)).then(src=>{
     if(id!==version)return;
     const img=add('img','','',body);img.src=src;img.alt=t('示範檔案二維碼','Demo profile QR');
    }).catch(()=>{body.textContent=t('請重新載入。','Please reload.')});
   }
  }
  if(['edit','live','report','sent'].includes(stage))hint(t('僅供示範，不會刊登、上傳或發送通知。','Demo only. No posts, uploads or notifications.'));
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
 if(view==='lucky-alert')stage='detail';
 if(view==='lucky-lost'||view==='lucky-profile'){active=view==='lucky-lost';stage='finder';back=active?'live':'intro'}
 mountInline();
 window.addEventListener('tsun-language-change',mountInline);
 if(!directTagDesign&&['lucky-profile','lucky-lost','lost-guide','lucky-alert'].includes(view))
  window.addEventListener('load',()=>requestAnimationFrame(()=>card.scrollIntoView({block:'start'})),{once:true});
})();
