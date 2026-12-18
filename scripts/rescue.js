'use strict';
function mountRescue(demo){
 const pet=state.pet, petName=pet.pet_name||name(), phone=pet.owner_phone||'', esc=escapeHtml;
 const storage='rescue.lucky', box=document.createElement('div');
 let report=(demo?JSON.parse(localStorage.getItem(storage)||'null'):state.missing)||{active:false};
 if(demo&&window.Trail&&report.active&&!Trail.read())report={active:false};
 let details={...report}, showPhone=false;
 const link=()=>demo?new URL('/owner-result.html?lang='+locale()+'&lost='+Number(report.active),location.origin).href:
   state.links.find(item=>item.slug===state.slug).url;
 const alertId=()=>demo?window.Trail?.read()?.id:report.id;
 const qrTitle=t('檔案二維碼','Profile QR'),posterTitle=t('尋狗海報','Lost dog poster');
 box.id='rescue';ui.append(box);
 function draw(){
  box.className=report.active?'active':'';
  box.innerHTML='<div class="rtop"><div><strong>'+t('走失模式','Lost mode')+'</strong><small>'+
   (report.active?t('已開啟 · 優先顯示求助資訊','On · Help shown first'):t('已關閉','Off'))+'</small></div>'+
   '<button class="alarm" type="button">'+(report.active?t('已找回','Found safe'):t('開啟','Turn on'))+'</button></div>'+
   '<div class="rgrid">'+[qrTitle,posterTitle].map((title,i)=>'<button type="button"><svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"><path d="'+(i?'M4 2h16v20H4zM7 6h10v7H7zM7 16h10M7 19h6':'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4M14 19v2h3M21 20v2')+'"/></svg>'+title+'</button>').join('')+'</div>'+
   (report.active?'<button type="button" class="plain">'+t('修改求助資訊','Edit alert')+'</button>':'')+
   (demo?'<small>'+t('Lucky 示範 · 預覽有效期最多 48 小時，請使用模擬資料。','Lucky demo · Preview available up to 48 hours. Use sample details.')+'</small>':'');
  box.querySelectorAll('button').forEach((b,i)=>b.onclick=[()=>report.active?found():editor(),()=>art(false),()=>{showPhone=false;art(true)},()=>editor()][i]);
  const help=document.createElement('button');help.type='button';help.className='rescueHelp';
  help.textContent=t('如何使用？','How to use');help.setAttribute('aria-haspopup','dialog');
  box.querySelector('.rtop strong').after(help);
  help.onclick=()=>{
   const dialog=modal(t('如何使用走失模式？','How to use Lost Mode'));
   const body=dialog.querySelector('.rbody');
   const list=document.createElement('ol');list.className='rescueSteps';body.append(list);
   for(const [title,copy] of [
    [t('開啟走失模式','Turn on Lost mode'),t('點「開啟」，可填寫城市及最後出現地點、時間及留言。掃描名牌或開啟尋狗連結的人可查看這些資料，請勿填寫住址。','Tap Turn on. You can add the last known location, time and a note. Anyone who scans the tag or opens the alert link can see these details. Leave out your home address.')],
    [t('在官網發佈尋狗啟事（選填）','Post on the 8TSUN8 website (optional)'),t('如想公開求助，請勾選「同時在 8TSUN8 官網發佈尋狗啟事」並選擇地區。訪客可查看走失資訊及你的電話號碼。預設不勾選，不會在官網列表刊登。最後點「確認開啟走失模式」。','To make the alert public, tick “Also post on the 8TSUN8 website” and choose a country or region. Visitors can see the alert and your phone number. The box is off by default. Leave it unticked to stay off the public list. Then tap Turn on lost mode.')],
    [t('申請 Instagram 協助（選填）','Instagram assistance (optional)'),t('勾選「申請 8TSUN8 官方 Instagram 協助發布」並儲存。無需在官網刊登。審核通過後由團隊手動發布。','Tick the Instagram request and save. A website listing is not required. Our team reviews requests and posts manually.')],
    [t('生成尋狗海報','Create a poster'),t('點「尋狗海報」即可生成。需要修改時，點「補充時間、地點及電話」。這些修改只影響海報。','Tap Lost dog poster. Use Edit time, place & phone to change just the poster.')],
    [t('自行分享','Share it yourself'),t('點「分享海報」選擇手機上的應用程式，或儲存後上傳到 WhatsApp、Facebook、Instagram、Threads、小紅書或微信朋友圈。','Tap Share poster to choose an app, or save the image for WhatsApp, Facebook, Instagram, Threads, Xiaohongshu or WeChat Moments.')],
    [t('找回毛孩後','Once your pet is home'),t('點「已找回」再確認，並自行撤回已分享的海報。','Tap Found safe and confirm. Remove any posters you shared separately.')]
   ]){
    const item=document.createElement('li'),heading=document.createElement('b');heading.textContent=title;item.append(heading,document.createTextNode(copy));list.append(item);
   }
  };
  if(window.Trail){
   Trail.mount({box,modal,t,locale,pet,report,demo});
   if(location.hash==='#rescue')requestAnimationFrame(()=>box.scrollIntoView({block:'center'}));
  }
  if(demo&&$('#scan'))$('#scan').href=link();
 }
 function modal(title){
  const d=document.createElement('dialog');d.className='rbox';d.setAttribute('aria-label',title);
  d.innerHTML='<div class="rtop"><strong>'+esc(title)+'</strong><button class="rclose" aria-label="'+t('關閉','Close')+'">×</button></div><div class="rbody"></div><div role="alert"></div>';
  document.body.append(d);d.onclose=()=>d.remove();d.querySelector('button').onclick=()=>d.close();d.showModal();
  return d;
 }
 function fields(d,poster){
  const body=d.querySelector('.rbody');
  body.innerHTML='<small>'+ (poster?t('只修改海報，不會更改公開檔案。','These edits affect only the poster.'):t('掃描名牌或開啟尋狗連結的人可查看以下資料，請勿填寫住址。只有勾選下方選項，才會在官網列表刊登。','Anyone who scans the tag or opens the alert link can see these details. Leave out your home address. Your alert appears in the public list only if you tick the box below.'))+'</small>'+
   '<label>'+t('最後出現地點','City and landmark')+'<input maxlength="48" id="rarea" placeholder="'+t('城市、街道或地標','City, street or landmark')+'"></label>'+
   '<label>'+t('走失時間（當地）','Last seen (local time)')+'<input type="datetime-local" id="rseen"></label>'+
   '<label>'+t('給拾獲者的留言','Message to finder')+'<textarea rows="2" maxlength="90" id="rnote"></textarea></label>'+
   (poster&&phone?'<div class="posterPrivacy"><label class="rescueCheck"><input type="checkbox" id="rphone" aria-describedby="rphoneHint" autocomplete="off"><span>'+t('在尋狗海報上顯示我的電話號碼','Show my phone number on the poster')+'</span></label>'+
    '<small id="rphoneHint">'+t('勾選後，任何看到海報的人都能看到你的電話號碼。','If selected, anyone who sees the poster can see your phone number.')+'</small></div>':'')+
   '<button class="go wide">'+(poster?t('更新海報','Update poster'):report.active?t('儲存求助資訊','Save alert'):t('確認開啟走失模式','Turn on lost mode'))+'</button>';
  for(const k of ['area','seen','note'])d.querySelector('#r'+k).value=(poster?details:report)[k]||'';
  if(!poster&&window.Trail&&window.LostDistricts){
   const block=document.createElement('div');block.className='listingChoice';
   block.innerHTML='<label class="rescueCheck"><input type="checkbox" id="rlisted" aria-describedby="listingHint" autocomplete="off"><span>'+t('同時在 8TSUN8 官網發佈尋狗啟事','Also post on the 8TSUN8 website')+'</span></label>'+
    '<small id="listingHint">'+t('訪客可查看走失資料及主人電話。取消勾選並儲存即可下架。','Visitors can view the alert and your phone number. Untick and save to unlist.')+'</small>'+
    '<div id="listRegion"></div><input type="hidden" id="rdistrict">'+
    '<label class="rescueCheck"><input type="checkbox" id="rig" autocomplete="off" aria-describedby="igHint"><span>'+t('申請 8TSUN8 官方 Instagram 協助發布','Request a post on 8TSUN8’s Instagram')+'</span></label>'+
    '<small id="igHint">'+t('團隊會先審核。發布後，任何人都可看到海報並透過連結查看你的電話。取消勾選並儲存可撤回，已發帖文需人手移除。','Our team reviews requests first. A public post shares the poster and a link to your phone number. Untick and save to withdraw. Published posts are removed manually.')+'</small>'+
    '<small>'+t('兩項均為自選。你隨時可以自行分享海報。','Both options are voluntary. You can always share the poster yourself.')+'</small>';
   body.querySelector('button').before(block);
   const consent=d.querySelector('#rlisted'),district=d.querySelector('#rdistrict');
   consent.checked=report.active===true&&report.listed===true;district.value=report.district||'';
   d.querySelector('#rig').checked=report.active===true&&report.instagram===true;
   const country=window.LostRegionPicker(d.querySelector('#listRegion'),window.LostDistricts,t,district.value,id=>{district.value=id;d.querySelector('[role=alert]').textContent=''});
   consent.onchange=()=>{d.querySelector('#listRegion').hidden=!consent.checked;country.required=consent.checked;d.querySelector('[role=alert]').textContent=''};
   consent.onchange();
  }
  if(d.querySelector('#rphone'))d.querySelector('#rphone').checked=showPhone;
  body.querySelector('button').onclick=()=>{
   const data={active:true};for(const k of ['area','seen','note'])data[k]=d.querySelector('#r'+k).value.trim();
   if(d.querySelector('#rlisted')){
    data.listed=d.querySelector('#rlisted').checked;data.district=data.listed?d.querySelector('#rdistrict').value:'';
    data.instagram=d.querySelector('#rig').checked;
    if((data.listed||data.instagram)&&!data.area){
     d.querySelector('[role=alert]').textContent=t('請填寫城市及地標。','Enter the city and landmark.');
     d.querySelector('#rarea').focus();return;
    }
    if(data.listed&&!data.district){
     d.querySelector('[role=alert]').textContent=t('請選擇最後出現的地區。','Choose the region where your dog was last seen.');
     d.querySelector('#listRegion select').focus();return;
    }
   }
   if(!poster)return update(d,data);
   showPhone=!!d.querySelector('#rphone')?.checked;details=data;d.close();art(true);
  };
 }
 function editor(){fields(modal(t('走失模式','Lost mode')),false)}
 function found(){
  const d=modal(t('已經找到牠了嗎？','Back home safely?'));
  d.querySelector('.rbody').innerHTML='<p>'+t('關閉後會清除求助資訊，原有檔案和二維碼繼續有效。官網啟事會下架，官方 Instagram 帖文由團隊手動移除。自行分享的海報請自行撤回。','Turning off clears the alert. The profile and QR still work. Remove any shared posters separately.')+'</p><button class="go wide">'+t('確認已找回','Turn off lost mode')+'</button>';
  d.querySelector('.go').onclick=()=>update(d,{active:false});
 }
 async function update(d,data){
  d.querySelectorAll('button').forEach(b=>b.disabled=true);d.oncancel=e=>e.preventDefault();
  try{
   const previousId=!data.active&&report.active?alertId():null;
   if(demo&&window.Trail)await Trail.update(data,pet,report.active);
   if(demo)localStorage.setItem(storage,JSON.stringify(data));
   if(!demo&&data.active&&window.Trail)data=await Trail.prepare(data,pet);
   if(!demo&&report.active&&report.id)data.id=report.id;
   report=demo?data:await request('missing',{data});
   state.missing=report;details={...report};showPhone=false;draw();d.close();
   if(window.Trail&&!report.active&&previousId){
    const a=document.createElement('a');a.className='button';a.textContent=t('查看平安回家感謝頁','View thank-you page');a.href=Trail.url(previousId,locale());a.target='_blank';a.rel='noopener noreferrer';box.append(a);
   }
   toast(report.active?t('求助資訊已更新','Alert updated'):t('歡迎回家！','Welcome home!'));
  }catch{
   d.oncancel=null;d.querySelectorAll('button').forEach(b=>b.disabled=false);
   d.querySelector('[role=alert]').textContent=t('未能儲存，請重新登入再試。','Could not save. Sign in again and retry.');
  }
 }
 async function art(poster){
  const title=poster?posterTitle:qrTitle,d=modal(title),body=d.querySelector('.rbody');
  body.textContent=t('正在製作…','Preparing…');
  try{
   const publicId=poster&&report.active&&window.Trail&&alertId();
   const url=publicId?Trail.url(publicId,locale()):link(),qr=qrcode(0,'M');qr.addData(url);qr.make();
   const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=poster?1440:1080;
   const ctx=canvas.getContext('2d'),ink='#163e46',green='#146b5f';
   function fill(c,x,y,w,h){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
   function code(x,y,w){
    const n=qr.getModuleCount(),u=Math.floor(w/(n+8)),gap=Math.floor((w-n*u)/2);
    fill('white',x,y,w,w);
    for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(qr.isDark(r,c))fill('#102e35',x+gap+c*u,y+gap+r*u,u,u);
   }
   function line(str,y,size,color=ink,x=540,w=964,align='center'){
    ctx.font='bold '+size+'px -apple-system,Arial,sans-serif';ctx.fillStyle=color;ctx.textAlign=align;
    ctx.fillText(String(str||'').replace(/\s+/g,' '),x,y,w);
   }
   fill('#fffdf7',0,0,1080,canvas.height);
   if(!poster){
    fill('#e4f6f0',0,0,1080,1080);
    line(petName,111,74);code(140,151,800);line('8TSUN8   •   '+t('寵物檔案','PET PROFILE'),1030,39,green);
   }else{
    const red='#cc2834',navy='#122f42',sun='#ffd354';
    fill(red,0,0,1080,166);
    line(t('尋 狗 啟 事','MISSING DOG'),121,106,'white');
    fill(sun,0,166,1080,10);
    const img=new Image();img.src=photo();
    try{await img.decode()}catch{img.src='/assets/8tsun8-icon.png';await img.decode()}
    const scale=Math.min(1080/img.naturalWidth,534/img.naturalHeight);
    const w=img.naturalWidth*scale,h=img.naturalHeight*scale;
    ctx.drawImage(img,(1080-w)/2,176+(534-h)/2,w,h);
    line(petName,793,88,navy);
    const breed=demo&&petName==='Lucky'?t('唐狗','Mixed breed'):pet.breed;
    line(breed||t('請幫我回家','Please help me get home'),842,36,navy);
    fill(sun,0,864,1080,132);
    const seen=details.seen?.replace('T',' ');
    const area=details.area||t('請幫忙留意','Please keep a lookout');
    line(area,seen?927:949,56,navy);
    if(seen)line(seen,974,36,navy);
    const note=details.note||t('即使只是遠遠看見牠，也可以告訴我們。請勿追趕牠。','Even a brief sighting can help. Please don’t chase.');
    const rows=[];let row='';
    ctx.font='bold 34px Arial,sans-serif';
    for(const unit of note.replace(/\s+/g,' ').match(/[a-zA-Z0-9’']{1,15}|./gu)||[]){
     if(row&&ctx.measureText(row+unit).width>986&&rows.length<2){rows.push(row.trim());row=''}
     row+=unit;
    }
    rows.push(row.trim());
    rows.forEach((str,j)=>line(str,1078+(j-(rows.length-1)/2)*40,34,navy));
    fill(navy,0,1134,1080,306);code(34,1152,270);
    line(t('掃碼提供線索或聯絡主人','Scan to report a sighting'),showPhone?1211:1246,52,'white',346,697,'left');
    if(t(false,true))line('or contact the owner',showPhone?1265:1306,49,'white',346,697,'left');
    if(showPhone)line(phone,1328,51,sun,346,697,'left');
    line('8TSUN8'+(demo?t('   ·   示範','   ·   DEMO'):''),showPhone?1390:1373,34,sun,346,684,'left');
   }
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error();
   if(!d.open)return;
   const file=new File([blob],poster?'8TSUN8-missing.png':'8TSUN8-QR.png',{type:'image/png'});
   const objectUrl=URL.createObjectURL(blob);
   d.addEventListener('close',()=>setTimeout(()=>URL.revokeObjectURL(objectUrl),30000));
   body.innerHTML='<img alt="'+title+'">'+(poster?'<button class="wide">'+t('補充時間、地點及電話','Edit time, place & phone')+'</button>':'')+
    '<small>'+(publicId?t('掃碼可查看尋狗資訊、提供線索或致電主人。','Scan to see the alert, report a sighting or call the owner.'):t('掃碼可查看公開檔案及聯絡電話。','Scan to see the public profile and contact numbers.'))+
    (demo?t(' 示範連結需要預覽權限。',' Demo links require preview access.'):publicId?'':t(' 開啟檔案可能觸發掃描通知。',' Opening may trigger a scan alert.'))+'</small>'+
    (poster?'<small>'+t('自行分享到 WhatsApp、Facebook、Instagram 等。找不到應用程式？儲存圖片後再上傳。','Share to WhatsApp, Facebook, Instagram or other apps. If an app is missing, save the image and upload it there.')+'</small>':'')+
    '<div class="rgrid"><button>'+t('儲存圖片','Save image')+'</button><button class="go">'+(poster?t('分享海報','Share poster'):t('分享檔案','Share profile'))+'</button></div><a rel="noreferrer" target="_blank">'+(publicId?t('預覽尋狗頁面','Preview lost dog page'):t('查看公開檔案','View public profile'))+' ↗</a>';
   body.querySelector('img').src=objectUrl;
   body.querySelector('a').href=url;
   if(poster)body.querySelector('.wide').onclick=()=>{d.close();fields(modal(posterTitle),true)};
   const [save,share]=body.querySelectorAll('.rgrid button');
   function download(){const a=document.createElement('a');a.href=objectUrl;a.download=file.name;document.body.append(a);a.click();a.remove()}
   const files={files:[file]};
   save.onclick=()=>{download();d.querySelector('[role=alert]').textContent=t('也可長按圖片儲存到相簿。','You can also press and hold the image to save it.')};
   share.onclick=async()=>{
    try{
     if(navigator.share&&(!poster||navigator.canShare?.(files)))await navigator.share(poster?files:{title:petName,url});
     else if(poster)download();
     else{await navigator.clipboard.writeText(url);d.querySelector('[role=alert]').textContent=t('已複製連結','Link copied')}
    }catch(e){if(e.name!=='AbortError')d.querySelector('[role=alert]').textContent=t('請長按圖片或連結分享。','Press and hold the image or link to share.')}
   };
  }catch{body.textContent=t('製作失敗，請重新載入再試。','Could not create image. Reload and retry.')}
 }
 draw();
}

