(()=>{
 const card=document.createElement('section'),win=document.createElement('div');
 card.id='luckyTry';win.id='luckyView';card.translate=false;
 const eyebrow=document.createElement('small'),heading=document.createElement('h2');
 heading.id='luckyTitle';card.setAttribute('aria-labelledby',heading.id);
 card.append(eyebrow,heading,win);demo.querySelector('.lt-show').after(card);
 const english=()=>document.documentElement.lang.startsWith('en');
 const t=(zh,en)=>english()?en:zh;
 const districts=[
 ['central-western','中西區','Central and Western'],['eastern','東區','Eastern'],['southern','南區','Southern'],['wan-chai','灣仔區','Wan Chai'],
 ['kowloon-city','九龍城區','Kowloon City'],['kwun-tong','觀塘區','Kwun Tong'],['sham-shui-po','深水埗區','Sham Shui Po'],['wong-tai-sin','黃大仙區','Wong Tai Sin'],['yau-tsim-mong','油尖旺區','Yau Tsim Mong'],
 ['islands','離島區','Islands'],['kwai-tsing','葵青區','Kwai Tsing'],['north','北區','North'],['sai-kung','西貢區','Sai Kung'],['sha-tin','沙田區','Sha Tin'],['tai-po','大埔區','Tai Po'],['tsuen-wan','荃灣區','Tsuen Wan'],['tuen-mun','屯門區','Tuen Mun'],['yuen-long','元朗區','Yuen Long'],
 ['other','其他地區','Other areas']
];
 const view=tsunHomeEntry.searchParams.get('show');
 let active=false,version=0,ready,stage='intro',back='intro',via='poster';
 let listed=false,district='',shot='',place='',time='',note='',wasPublic=false;
 let draft={},before={},tip={},imageKey='',imageJob;
 function reset(){
  if(shot)URL.revokeObjectURL(shot);
  active=listed=wasPublic=false;district=shot=place=time=note=imageKey='';
  draft={};before={};tip={};imageJob=null;via='poster';back='intro';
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
  const step=({intro:1,edit:1,live:2,poster:2,link:2,group:3,directory:3,shared:3,detail:3,report:3,sent:4,inbox:4,confirm:5,home:5,closed:5})[stage];
  const role=stage==='finder'?'finder':['group','directory','shared','detail','report','closed'].includes(stage)?'neighbour':'owner';
  const roleLabel={
   owner:t('你現在是 Lucky 的主人','You’re Lucky’s owner'),
   neighbour:t('你現在是附近的街坊','You’re a neighbour'),
   finder:t('你現在是拾獲者','You’re the finder')
  }[role];
  const titles={
   intro:t('如果 Lucky 走失了，第一步做甚麼？','What if Lucky goes missing?'),
   edit:t('最後在哪裡見到 Lucky？','Where was Lucky last seen?'),
   live:listed?t('已在「尋找走失毛孩」刊登','Listed in Lost Pets'):t('走失模式已開啟，未在官網刊登','Lost Mode on · Not listed'),
   poster:t('把海報傳給附近的街坊','Share the poster with neighbours'),
   link:t('分享尋狗資訊','Share alert'),
   group:t('街坊在群組看到這張海報','A neighbour sees your poster'),
   shared:t('街坊收到你分享的連結','A neighbour gets your link'),
   directory:t('街坊在官網找到 Lucky','A neighbour finds Lucky on the website'),
   detail:t('你見過 Lucky 嗎？','Have you seen Lucky?'),
   report:t('告訴主人你在哪裡見過牠','Tell the owner where you saw Lucky'),
   sent:t('有人提供了新線索','A new sighting for Lucky'),
   inbox:t('線索與地圖','Tips & map'),
   confirm:t('確認已找回 Lucky？','Is Lucky home safe?'),
   home:t('Lucky 已平安回家！','Lucky is home safe!'),
   closed:t('謝謝你幫忙尋找 Lucky！','Thank you for helping find Lucky!'),
   finder:t('拾獲者掃描名牌後','When someone scans the tag'),
   profile:t('檔案二維碼','Profile QR')
  };
  const head=add('div','','roleBar '+role);
  add('strong',roleLabel,'',head);
  add('span',t('示範','Demo')+(step?' · '+step+'/5':''),'',head);
  if(step){
   const track=add('div','','track');
   for(let n=1;n<=5;n++)add('span','',n<=step?'done':'',track);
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
  function previewDogLink(){
   const item=action('',()=>go('detail'),'listing');
   dog(item);add('span',t('查看詳情及提供線索 →','View & report →'),'',item);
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
   info(t('點右上角人像，選「管理 NFC 檔案」。用下單電郵登入，選擇毛孩，在「走失模式」旁點「開啟」。','Tap the profile icon at the top right and choose Manage NFC Profile. Sign in with your order email, select your pet and tap Turn on next to Lost Mode.'));
   const row=dog(panel,true);
   action(t('開啟','Turn on'),()=>go('edit'),'turnOn',row);
   hint(t('在此用 Lucky 試一次，毋須登入，不會真的刊登。','Try it here with Lucky. No sign-in or real listing.'));
  }else if(stage==='edit'){
   hint(t('可修改示例。請勿填寫住址或私人資料。','Try editing these examples. Leave out personal details.'));
   const fields=add('div','','lastSeen');
   const area=field(fields,t('最後出現地點','Last seen near'),report.area,'text',48,v=>draft.area=v);
   const seen=field(fields,t('當地時間','Local time'),report.seen,'time',5,v=>draft.seen=v);
   const message=field(panel,t('給拾獲者的留言','Message to finder'),report.note,'text',90,v=>draft.note=v);
   const block=add('div','','consentBox');
   const label=add('label','','agree',block),box=add('input','','',label);
   box.type='checkbox';box.autocomplete='off';box.checked=listed;
   add('span',t('同時在 8TSUN8 官網發佈尋狗啟事','Also post on the 8TSUN8 website'),'',label);
   const explain=add('div','','smallCopy',block);
   const row=add('label',t('最後出現的地區','Last seen in'),'',block);
   const select=add('select','','',row);
   for(const [key,zh,name] of [['','選擇地區','Choose a district'],...districts]){
    add('option',t(zh,name),'',select).value=key;
   }
   select.value=district;
   const error=add('div','','error');error.setAttribute('role','alert');
   const refresh=()=>{
    row.hidden=!box.checked;select.required=box.checked;error.textContent='';
    explain.textContent=box.checked?t('請選擇地區（九龍公園屬油尖旺區）。官網訪客可查看走失資訊及主人電話。','Choose a district (Yau Tsim Mong for Kowloon Park). Visitors can see the alert and your phone number.'):t('想讓街坊在官網找到 Lucky？勾選後選擇地區。不勾選也能分享連結和海報。','Tick and select a district to appear in Lost Pets. You can still share a link or poster without listing.');
   };
   box.onchange=()=>{listed=box.checked;refresh()};
   select.onchange=()=>{district=select.value;error.textContent=''};
   refresh();
   action(active?t('儲存求助資訊','Save alert'):t('確認開啟走失模式','Turn on lost mode'),()=>{
    if(box.checked&&!select.value){error.textContent=t('請選擇地區。九龍公園位於油尖旺區。','Select a district. Kowloon Park is in Yau Tsim Mong.');select.focus();return}
    listed=box.checked;district=listed?select.value:'';
    for(const [key,input] of Object.entries({area,seen,note:message})){
     if(input.value.trim()!==report[key])draft[key]=input.value.trim();
    }
    active=true;go('live');
   });
   hint(t('掃描名牌或打開連結的人可查看求助資料及電話。','Anyone with the tag or link can see your alert and phone number.'));
   if(active)minor(t('取消修改','Cancel changes'),()=>{listed=before.listed;district=before.district;draft=before.draft;go('live')});else minor(t('取消','Cancel'),clean);
  }else if(stage==='live'){
   dog();
   info(listed?t('街坊可在官網按地區找到 Lucky。掃描名牌的人也會先看到求助訊息。','Neighbours can find Lucky by district on the website. Anyone scanning the tag sees the alert first.'):t('掃描名牌的人會先看到求助訊息。Lucky 仍有專屬尋狗頁，你可以主動分享連結或海報。','People scanning the tag see the alert first. Lucky still has an alert page you can share directly.'));
   result(t('下一步，讓附近的人知道。點「尋狗海報」，剛才的資料會自動填入。掃碼就能打開同一個尋狗頁。','Next, reach people nearby. Tap Lost dog poster to use the details you entered. Its QR opens the same alert page.'));
   action(t('尋狗海報 →','Lost dog poster →'),()=>go('poster'));
   hint(t('由你決定分享給誰，系統不會代發。','You choose who to share with. Nothing is sent automatically.'));
   const options=add('div','','quickLinks');
   action(t('分享尋狗資訊','Share alert'),()=>go('link'),'textLink',options);
   if(listed)action(t('以街坊身份查看啟事','View listing as neighbour'),()=>{via='directory';go('directory')},'textLink',options);
   const more=add('details','','more');
   add('summary',t('其他操作','More options'),'',more);
   const extra=(label,fn)=>action(label,fn,'minor',more);


   extra(t('修改求助資訊','Edit alert'),()=>{before={listed,district,draft:{...draft}};go('edit')});
   extra(t('線索與地圖','Tips & map'),()=>go('inbox'));
   extra(t('拾獲者畫面','Finder view'),()=>side('finder'));
   extra(t('檔案二維碼','Profile QR'),()=>side('profile'));
   extra(t('已找回','Found safe'),()=>side('confirm'));
  }else if(stage==='poster'){
   showPoster(panel,true);
   info(t('可把海報傳到附近的 WhatsApp 群組，或印出來張貼。街坊掃碼便可提供線索，不用找到狗牌。','Send the poster to a local WhatsApp group or print it. Neighbours can scan the code to report a sighting without the tag.'));
   action(t('模擬分享到群組，轉到街坊視角 →','Simulate sharing · See as a neighbour →'),()=>{via='group';go('group')});
   minor(t('改為分享文字及連結','Share text and a link instead'),()=>go('link'));
   hint(t('示範海報含試填文字。跨裝置掃碼只顯示 Lucky 的範例資料。','The image includes your sample text. A scan on another device shows the default Lucky example.'));
   previous('live',t('返回尋狗頁管理','Back to alert options'));
  }else if(stage==='link'){
   info(t('在檔案內點「分享尋狗資訊」，再選「分享文案及連結」或「複製連結」。收件人可直接開啟尋狗頁。','In the profile, tap Share alert, then Share text & link or Copy link. Recipients can open the alert directly.'));
   const preview=add('div','','sharedCard');
   add('strong',t('請幫忙留意 Lucky','Please look out for Lucky'),'',preview);
   add('div',summary,'',preview);add('div',report.note,'',preview);
   add('div',t('8TSUN8 · Lucky 的尋狗頁','8TSUN8 · Lucky’s alert'),'status',preview);
   action(t('模擬分享連結，轉到街坊視角 →','Simulate sending · See as a neighbour →'),()=>{via='shared';go('shared')});
   previous('live');
  }else if(stage==='group'){
   const chat=add('div','','sharedCard');
   add('strong',t('WhatsApp · 街坊群組','WhatsApp · Neighbours'),'status',chat);
   add('div',t('發送者：Lucky 的主人','From Lucky’s owner'),'messageAuthor',chat);
   add('p',t('「這是我的狗狗 Lucky。有人剛才見過牠嗎？」','“This is my dog, Lucky. Has anyone seen him?”'),'',chat);
   showPoster(chat,false);
   info(t('你剛才見過一隻很像 Lucky 的狗。掃描海報，就可以告訴主人。','You just saw a dog like Lucky. Scan the poster to tell the owner.'));
   action(t('模擬掃碼查看啟事 →','Simulate scanning the poster →'),()=>go('detail'));
   previous('poster',t('返回主人畫面','Back to owner'));
  }else if(stage==='shared'){
   const chat=add('div','','sharedCard');
   add('strong',t('發送者：Lucky 的主人','From Lucky’s owner'),'status',chat);
   add('p',t('「你剛才在附近，有沒有見過 Lucky？」','“You were nearby. Did you happen to see Lucky?”'),'',chat);
   add('div',summary,'',chat);
   action(t('打開 Lucky 的尋狗連結 →','Open Lucky’s alert link →'),()=>go('detail'));
   previous('link',t('返回主人畫面','Back to owner'));
  }else if(stage==='directory'){
   add('div',t('尋找走失毛孩 · ','Lost Pets · ')+region(),'status');
   info(t('街坊在官網選擇這個地區，就會看到 Lucky 的啟事。','A neighbour selects this district and sees Lucky’s listing.'));
   previewDogLink();
   previous('live',t('返回主人畫面','Back to owner'));
  }else if(stage==='detail'){
   dog();
   info(t('主人電話 · 1234 5678（示範）','Owner · 1234 5678 (sample)'));
   info(t('即使只在遠處見過 Lucky，也可以告訴主人時間和地點。','Even a glimpse helps. Tell the owner when and where you saw Lucky.'));
   action(t('我見過牠 →','I’ve spotted this dog →'),()=>go('report'));
   if(via!=='direct')previous(via);
   else minor(t('從主人開啟走失模式開始','Start from the owner’s view'),clean);
  }else if(stage==='report'){
   const where=field(panel,t('目擊地點','Where'),tip.area??(report.area?report.area+t('附近',' (nearby)'):t('公園東門','Park entrance')),'text',48,v=>tip.area=v);
   const minutes=report.seen?Number(report.seen.slice(0,2))*60+Number(report.seen.slice(3,5))+15:945;
   const when=field(panel,t('目擊時間','Time'),tip.time??String(Math.floor(minutes/60)%24).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0'),'time',5,v=>tip.time=v);
   const msg=field(panel,t('補充說明（選填）','Note (optional)'),tip.note??t('牠正往東門方向走。','Heading towards the east gate.'),'text',160,v=>tip.note=v);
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
   action(t('模擬送出線索，轉回主人視角 →','Send sample report · Return to owner →'),()=>{
    if(!where.value.trim()||!when.value){error.textContent=t('請填寫目擊地點及時間。','Enter a location and time.');return}
    place=where.value.trim();time=when.value;note=msg.value.trim();go('sent');
   });
   previous('detail');
  }else if(stage==='sent'){
   result(t('街坊已提交目擊時間和地點。只有主人可查看這則線索。','A neighbour submitted a time and place. Only the owner can view the report.'));
   info(t('現在回到主人畫面。登入「管理 NFC 檔案」，選擇 Lucky，再點「線索與地圖」。','Back as the owner, sign in to Manage NFC Profile, choose Lucky and tap Tips & map.'));
   action(t('線索與地圖 · 1 則新線索 →','Tips & map · 1 new sighting →'),()=>go('inbox'));
  }else if(stage==='inbox'){
   if(place){
    const entry=add('div','','sharedCard');
    add('strong',time+' · '+place,'',entry);if(note)add('p',note,'',entry);
    if(shot){const img=add('img','','shot',entry);img.src=shot;img.alt=t('目擊相片','Sighting photo')}
    info(t('這是街坊剛才提交的線索。只有附座標的線索才會在地圖上顯示。','This is the report you just sent. Only reports with coordinates get a map pin.'));
    info(t('假設你按線索找到 Lucky，現在才點「已找回」。','Imagine you followed the tip and found Lucky. Now tap Found safe.'));
   }else{
    info(t('暫時未有線索。你可先把海報傳到附近的群組，再回來查看。','No sightings yet. Share the poster locally and check back here.'));
    action(t('尋狗海報 →','Lost dog poster →'),()=>go('poster'));
   }
   action(t('已找回','Found safe'),()=>side('confirm'),place?'primary':'minor');
   previous('live',t('返回尋狗頁管理','Back to alert options'));
  }else if(stage==='confirm'){
   info(listed?t('確認後，官網會撤下啟事，尋狗頁會顯示 Lucky 已回家。','Confirming removes the listing and updates the alert page to say Lucky is home.'):t('確認後，走失模式會關閉，尋狗頁會顯示 Lucky 已回家。','This turns off Lost Mode and shows that Lucky is home on the alert page.'));
   action(t('確認已找回','Turn off lost mode'),()=>{const wasListed=listed;reset();wasPublic=wasListed;go('home')});
   previous(back,t('繼續尋找','Keep looking'));
  }else if(stage==='home'){
   result(wasPublic?t('走失模式已關閉 · 官網啟事已下架','Lost Mode off · Listing removed'):t('走失模式已關閉 · 尋狗頁已更新','Lost Mode off · Alert updated'));
   info(t('再打開原連結或掃海報，街坊會看到平安消息。請自行撤下紙本海報，並在已分享的群組報平安。','The old link and poster code now show the good news. Take down printed posters and update the groups you shared with.'));
   action(t('轉到街坊視角，看看掃碼結果 →','See the scan as a neighbour →'),()=>go('closed'));
   minor(t('重新體驗','Try again'),clean);
  }else if(stage==='closed'){
   const img=add('img','','safeDog');img.src=faceURL;img.alt='Lucky';
   result(t('Lucky 已經平安回家了！','Lucky is home safe!'));
   info(t('尋狗頁已停止接收線索。狗牌的 NFC 檔案仍可正常使用。','This alert no longer accepts sightings. The NFC profile still works.'));
   action(t('回到主人視角重新體驗','Restart as Lucky’s owner'),clean);
   minor(t('以拾獲者身份查看檔案','View profile as finder'),()=>side('finder'));
  }else if(stage==='finder'||stage==='profile'){
   previous(back,back==='closed'?t('返回街坊視角','Back to neighbour'):t('返回主人視角','Back to owner'));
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
 if(view==='lucky-alert'){active=true;via='direct';stage='detail'}
 if(view==='lucky-lost'||view==='lucky-profile'){active=view==='lucky-lost';stage='finder';back=active?'live':'intro'}
 mountInline();
 window.addEventListener('tsun-language-change',mountInline);
 if(!directTagDesign&&['lucky-profile','lucky-lost','lost-guide','lucky-alert'].includes(view))
  window.addEventListener('load',()=>requestAnimationFrame(()=>card.scrollIntoView({block:'start'})),{once:true});
})();