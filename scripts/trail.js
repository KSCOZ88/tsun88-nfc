'use strict';
window.Trail=(()=>{
 const api=async(action,params={})=>{
  const r=await fetch('/api/order-email?trail=1',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...params})});
  if(!r.ok)throw Error(String(r.status));return r.json();
 };
 const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const slot='tsun.trail.v1',read=()=>JSON.parse(localStorage.getItem(slot)||'null');
 const url=(id,lang)=>(document.documentElement.hasAttribute('data-trial')?location.origin:'https://www.8tsun8.com')+'/trail.html?id='+id+'&lang='+lang;
 const update=async(data,pet,active)=>{
  let own=read();
  if(!data.active){if(own)await api('close',own);localStorage.removeItem(slot);return}
  const details=await prepare(data,pet,true);
  if(active&&own)data.ig_status=(await api('edit',{...own,data:details})).ig_status;
  else{own=await api('start',{data:details});data.ig_status=own.ig_status;localStorage.setItem(slot,JSON.stringify(own))}
 };
 async function prepare(data,pet,demo=false){
  const details=demo?{...data,name:pet.pet_name||'Lucky',breed:pet.breed||''}:{...data};
  if((data.listed||data.instagram)&&(demo&&pet.photo_data==='/owner-face.webp'||/^data:image\/(png|webp|jpeg);base64,/i.test(pet.photo_data||''))){
   const image=new Image();image.src=pet.photo_data;await image.decode();
   // Re-encode only the pet portrait. Never forward the profile or original file metadata.
   function jpeg(sizes,max){
    const canvas=document.createElement('canvas');
    for(const edge of sizes){
     const ratio=Math.min(1,edge/Math.max(image.width,image.height));
     canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));
     const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
     for(const quality of [.84,.65,.46,.28]){
      const s=canvas.toDataURL('image/jpeg',quality);
      if(s.length<=max)return s;
     }
    }
    throw Error('photo');
   }
   details.thumb=jpeg([200,148,110,70],11500);
   if(data.instagram)details.igPhoto=jpeg([720,600,424,278],175000);
   if(demo&&data.listed)details.image=details.igPhoto||jpeg([600,424,278],175000);
  }
  return details;
 };
 function map(root,points,t,selectable=false){
  let center=points.at(-1)||{lat:0,lng:0},zoom=points.length?15:0,selected=center;
  root.innerHTML='<div class="geo"></div><div class="duo"><button type="button">−</button><button type="button">+</button></div><small></small>';
  const pane=root.querySelector('.geo'),note=root.querySelector('small');
  const project=({lat,lng},n)=>[(lng+180)/360*n,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n];
  function draw(){
   const n=2**zoom,[x,y]=project(center,n),w=pane.clientWidth,h=pane.clientHeight;
   pane.replaceChildren();note.textContent='';
   for(let i=Math.floor(x-w/512);i<=Math.floor(x+w/512);i++)for(let j=Math.floor(y-h/512);j<=Math.floor(y+h/512);j++){
    if(j<0||j>=n)continue;
    const img=new Image();img.alt='';img.draggable=false;img.referrerPolicy='origin';
    img.style.cssText='left:'+Math.round(w/2+(i-x)*256)+'px;top:'+Math.round(h/2+(j-y)*256)+'px';
    img.onerror=()=>{note.textContent=t('底圖暫時無法載入。','Map tiles unavailable.')};
    img.src='https://tile.openstreetmap.org/'+zoom+'/'+((i+n)%n)+'/'+j+'.png';pane.append(img);
   }
   for(const p of points){
    const [px,py]=project(p,n),pin=document.createElement('span');
    pin.className='pin'+(p===selected?' selected':'');pin.textContent=p.number||'•';
    pin.style.left=(w/2+(px-x)*256)+'px';pin.style.top=(h/2+(py-y)*256)+'px';pane.append(pin);
   }
   pane.insertAdjacentHTML('beforeend','<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>');
  }
  root.querySelectorAll('button').forEach((b,i)=>{b.setAttribute('aria-label',i?t('放大','Zoom in'):t('縮小','Zoom out'));b.onclick=()=>{zoom=Math.min(18,Math.max(0,zoom+(i?1:-1)));draw()}});
  if(selectable)pane.onclick=e=>{
   if(e.target.closest('a'))return;
   const r=pane.getBoundingClientRect(),n=2**zoom,[x,y]=project(center,n);
   const lat=Math.atan(Math.sinh(Math.PI*(1-2*(y+(e.clientY-r.top-r.height/2)/256)/n)))*180/Math.PI;
   const lng=((x+(e.clientX-r.left-r.width/2)/256)/n*360+360)%360-180;
   if(Math.abs(lat)>85)return;
   if(zoom<13){center={lat,lng};zoom=Math.min(15,zoom+3);draw();return}
   selectable({lat,lng});
  };
  draw();return p=>{center=selected=p;draw()};
 }
 async function resize(file){
  const img=new Image(),src=URL.createObjectURL(file);
  try{
   img.src=src;await img.decode();
   const c=document.createElement('canvas'),scale=Math.min(1,900/Math.max(img.width,img.height));
   c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));
   c.getContext('2d').drawImage(img,0,0,c.width,c.height);
   for(const q of [.79,.57,.36,.18]){const data=c.toDataURL('image/jpeg',q);if(data.length<=190000)return data}
   throw Error();
  }finally{URL.revokeObjectURL(src)}
 }
 function mount({box,modal,t,locale,pet,report,demo}){
  const own=demo?read():{id:report.id};if(!own?.id||!report.active)return;
  const slug=demo?null:state.slug;
  const counts=()=>demo?api('count',own):request('sightingCount',{slug,trail:own.id});
  async function list(){
   if(demo)return api('list',own);
   const args={slug,trail:own.id};
   const result=await request('sightingList',args);
   let page=1;
   while(result.tips.length<result.total){
    const next=await request('sightingList',{...args,page:page++});
    if(!next.active)return next;
    if(!next.tips.length)break;
    result.tips.push(...next.tips);
   }
   return result;
  }
  const link=url(own.id,locale()),name=pet.pet_name||(demo?'Lucky':t('毛孩','my dog'));
  const el=document.createElement('div');el.className='trail';
  el.innerHTML='<div class="duo"><button type="button"></button><button type="button">'+t('分享尋狗資訊','Share alert')+'</button></div><a target="_blank" rel="noopener" class="action" href="'+esc(link)+'">'+t('預覽尋狗頁面 ↗','Preview lost dog page ↗')+'</a><small role="status"></small>';
  const directory=document.createElement('a');
  directory.className='directoryStatus';directory.href='/lost-pets.html?lang='+locale()+(report.listed?'&district='+encodeURIComponent(report.district):'');
  directory.textContent=report.listed?t('已在「尋找走失毛孩」展示 →','Listed in Lost Pets →'):t('未在「尋找走失毛孩」展示','Not listed in Lost Pets');
  el.append(directory);
  const ig=document.createElement('small');el.append(ig);
  function displayIg(value){
   const labels={pending:t('待審核','Pending review'),approved:t('已通過，待人手發布','Approved · awaiting post'),posted:t('已發布','Posted'),declined:t('未獲通過','Declined')};
   ig.textContent=labels[value]?'Instagram · '+labels[value]:'';
  }
  displayIg(report.ig_status);
  box.append(el);
  const [inbox,share]=el.querySelectorAll('button'),status=el.querySelector('small');
  const label=n=>inbox.textContent=t('線索與地圖','Tips & map')+(n?' · '+n:'');
  label(0);
  async function refresh(){
   if(!el.isConnected){clearInterval(interval);window.removeEventListener('focus',refresh);return}
   if(document.hidden)return;
   try{
    const {total,active,ig_status}=await counts();label(total);displayIg(ig_status);
    const count=total-Number(localStorage.getItem('seen.'+own.id)||0);
    status.textContent=!active?t('已平安回家，請重新整理。','Home safe. Refresh this page.'):count>0?t('有 '+count+' 條新線索，點上方查看。',count+' new sighting(s). Open Tips & map.'):'';
   }catch{status.textContent=t('暫時未能更新，請稍後重試。','Unable to refresh. Try again shortly.')}
  }
  const interval=setInterval(refresh,15000);window.addEventListener('focus',refresh);refresh();
  inbox.onclick=async()=>{
   const d=modal(t('目擊線索與地圖','Sightings & map')),root=d.querySelector('.rbody');root.classList.add('trail');root.textContent='…';
   try{
    const {tips,total}=await list();localStorage.setItem('seen.'+own.id,total);refresh();
    tips.sort((a,b)=>b.seen.localeCompare(a.seen));
    const points=tips.flatMap((tip,i)=>tip.point?[{...tip.point,number:i+1}]:[]);
    root.innerHTML='<div class="map"></div><small>'+t('僅主人可見。地圖只標示有座標的線索，並非即時追蹤。','Only you can see these reports. Pins show submitted locations, not live tracking.')+'</small>';
    if(!total)root.insertAdjacentHTML('beforeend','<article>'+t('暫未收到線索。有人透過尋狗頁面提供消息後，線索會在這裡顯示。','No sightings yet. Reports from the lost dog page will appear here.')+'</article>');
    const focus=points.length&&map(root.firstChild,points,t);
    tips.forEach((tip,i)=>{
     const p=points.find(p=>p.number===i+1),a=document.createElement('article');
     a.innerHTML=(tip.found?'<div class="notice">'+t('有人表示已找到牠','Someone reports having the dog')+'</div>':'')+'<b>'+(i+1)+' · '+esc(tip.area||t('目擊位置','Sighting'))+'</b><br>'+esc(tip.seen.replace('T',' '))+' '+t('當地時間','local time')+'<br>'+esc(tip.note);
     if(tip.photo){const pic=new Image();pic.src=tip.photo;pic.alt=t('目擊照片','Sighting photo');a.append(pic)}
     if(p){
      const b=document.createElement('button');b.textContent=t('在地圖查看','Show on map')+(p.accuracy?' · ±'+p.accuracy+' m':'');
      b.onclick=()=>{focus(p);root.firstChild.scrollIntoView({block:'nearest'})};a.append(b);
      const l=document.createElement('a');l.href='https://www.google.com/maps/search/?api=1&query='+p.lat+','+p.lng;l.target='_blank';l.rel='noreferrer';l.textContent=t('開啟 Google 地圖 ↗','Open Google Maps ↗');a.append(l);
     }
     root.append(a);
    });
   }catch{root.textContent=t('讀取失敗，請重試。','Could not load. Please retry.')}
  };
  share.onclick=()=>{
   const d=modal(t('分享尋狗資訊','Share alert')),r=d.querySelector('.rbody');r.classList.add('trail');
   r.innerHTML='<div class="duo"><button>中文</button><button>English</button></div><textarea rows="9" aria-label="'+t('尋狗文案','Alert text')+'"></textarea><button class="primary">'+t('分享文案及連結','Share text & link')+'</button><div class="duo"><button>'+t('複製全文','Copy text')+'</button><button>'+t('複製連結','Copy link')+'</button></div><small role="status"></small>';
   const [zh,en,go,copy,only]=r.querySelectorAll('button'),field=r.querySelector('textarea'),msg=r.querySelector('small');
   let href;
   function write(english){
    const tr=(a,b)=>english?b:a;href=url(own.id,english?'en':'zh-Hant');
    zh.classList.toggle('primary',!english);en.classList.toggle('primary',english);
    field.value=[tr('🐾 請幫忙尋找 '+name+'！','🐾 Please help us find '+name+'!'),pet.breed,
     report.area&&'📍 '+report.area,report.seen&&'🕒 '+report.seen.replace('T',' '),report.note,
     tr('看見牠？請在這裡告訴我地點和時間。','Spotted '+name+'? Please tell us where and when.'),href,tr('謝謝大家幫忙轉發！','Thank you for sharing!')].filter(Boolean).join('\n');
    msg.textContent=demo?t('示範連結僅限有預覽權限的人使用。','Demo links require preview access.'):t('持有連結的人可查看尋狗資訊及致電主人。','Anyone with the link can see the alert and call the owner.');
   }
   zh.onclick=()=>write(false);en.onclick=()=>write(true);write(locale()==='en');
   async function clip(value){try{await navigator.clipboard.writeText(value);msg.textContent=t('已複製','Copied')}catch{field.select();msg.textContent=t('請長按複製','Touch and hold to copy')}}
   only.onclick=()=>clip(href);copy.onclick=()=>clip(field.value);
   go.onclick=async()=>{try{if(navigator.share)await navigator.share({text:field.value});else await clip(field.value)}catch(e){if(e.name!=='AbortError')await clip(field.value)}};
  };
 }
 function visitor(){
  const params=new URLSearchParams(location.search),id=params.get('id'),en=params.get('lang')==='en';
  const t=(a,b)=>en?b:a,root=document.querySelector('main'),lang=document.querySelector('#language');
  document.documentElement.lang=en?'en':'zh-Hant';lang.textContent=t('EN','中文');
  const demo=document.documentElement.hasAttribute('data-trial');
  document.title=t('尋狗資訊','Lost dog alert')+' · 8TSUN8';
  const fromDirectory=params.get('from')==='directory';
  const back=document.createElement('a');
  back.href='/lost-pets.html?lang='+document.documentElement.lang;back.className='backDirectory';
  back.textContent=t('‹ 尋找走失毛孩','‹ Lost Pets');
  if(fromDirectory)document.querySelector('header b').replaceWith(back);
  lang.onclick=()=>location.replace(url(id,en?'zh-Hant':'en')+(fromDirectory?'&from=directory':''));
  let portrait=demo?'<img src="/owner-face.webp" width="94" height="94" style="object-fit:contain" alt="">':'';
  const trial=demo?'<small>'+t('8TSUN8 示範 · 請使用模擬資料','8TSUN8 demo · Use sample details')+'</small>':'';
  let mode='init',timer,phone='',generation=0;
  function finish(){
   mode='closed';phone='';portrait='';clearInterval(timer);
  }
  async function refresh(){
   if(document.hidden||mode==='closed')return;
   const current=++generation;
   try{
    const {active,info}=await api('public',{id,fromDirectory});
    if(current!==generation||mode==='closed')return;
    const name=esc(info.name||t('毛孩','your pet'));
    if(!active){
     finish();
     root.innerHTML=portrait+'<h1>'+name+t(' 已經平安回家了！',' is home safe!')+' ❤️</h1><p>'+t('謝謝每一位幫忙尋找、分享消息和關心 '+name+' 的朋友。','Thank you to everyone who looked for '+name+', shared the news or sent a kind word.')+'</p>'+trial;return;
    }
    const number=String(info.phone||'').replace(/[(). \-]/g,'');
    phone=!demo&&/^\+?\d{6,15}$/.test(number)?number:'';
    const contact=root.querySelector('a[data-call]');
    if(contact){contact.hidden=!phone;contact.href=phone?'tel:'+phone:''}
    if(mode!=='init')return;
    if(/^data:image\/(jpeg|png|webp);base64,/i.test(info.image||''))portrait='<img class="lostPhoto" alt="'+name+'" src="'+esc(info.image)+'">';
    mode='open';
    const district=window.LostDistricts.find(d=>d[0]===info.district)?.[en?2:1];
    const breed=demo&&['唐狗','Mixed breed'].includes(info.breed)?t('唐狗','Mixed breed'):info.breed;
    root.innerHTML=portrait+'<h1>'+t('請幫忙尋找 '+name,'Help find '+name)+'</h1><p>'+[breed,district,info.area&&'📍 '+info.area,info.seen&&info.seen.replace('T',' ')].filter(Boolean).map(esc).join(' · ')+'</p>'+
     (info.note?'<p class="notice">'+esc(info.note)+'</p>':'')+
     '<div id="choices"><p class="gentle">'+t('遠遠看見牠？不用靠近或掃狗牌。點「我見過牠」，填寫目擊時間和地點，送給主人。請勿追趕。','No need to approach or scan a tag. Tap “I’ve spotted this dog” to send the time and place to the owner. Please don’t chase.')+'</p>'+
     '<button class="primary" id="start">'+t('我見過牠','I’ve spotted this dog')+'<span>'+t('告訴主人在哪裡、何時見過牠','Tell the owner where and when')+'</span></button>'+
     '<button id="found">'+t('我已找到牠','I’ve found this dog')+'<span>'+t('牠在我身邊，我想聯絡主人','The dog is with me. Contact the owner')+'</span></button></div>'+trial;
    root.querySelector('#start').onclick=()=>form(false);
    root.querySelector('#found').onclick=()=>form(true);
   }catch(e){
    if(current!==generation||mode==='closed')return;
    if(['404','410'].includes(e.message)){finish();root.textContent=t('這則尋狗資訊已下架或已過期。','This listing has been withdrawn or expired.');return}
    if(mode==='init')root.textContent=e.message==='429'?t('人數較多，請稍後再試。','Please wait a moment and try again.'):t('此連結已失效或暫時無法開啟。','This link has expired or is unavailable.')}
  }
  function form(found){
   const choices=root.querySelector('#choices');choices.hidden=true;
   const step=document.createElement('section');choices.after(step);
   step.innerHTML='<button class="back" type="button">'+t('‹ 返回選擇','‹ Back')+'</button><h2>'+ (found?t('我已找到牠','I’ve found this dog'):t('我見過牠','I’ve spotted this dog'))+'</h2>';
   step.querySelector('button').onclick=()=>{step.remove();choices.hidden=false};
   if(found){
    const contact=document.createElement('div');
    if(demo){
     contact.innerHTML='<button type="button" class="primary">'+t('致電主人（示範）','Call owner (demo)')+'</button><p role="status"></p>';
     contact.querySelector('button').onclick=()=>contact.querySelector('p').textContent=t('示範號碼 1234 5678 · 不會撥出電話','Sample number 1234 5678 · No call will be placed');
    }else if(phone){
     const call=document.createElement('a');call.className='action';call.dataset.call='';call.href='tel:'+phone;
     call.textContent=t('致電主人','Call owner');contact.append(call);
    }
    const help=document.createElement('small');
    help.textContent=t('你可以把你和牠所在的位置傳給主人。只有主人確認後，尋狗頁面才會關閉。','You can send your location below. Only the owner can close the alert.');
    contact.append(help);
    step.append(contact);
   }
   const f=document.createElement('form');
   f.innerHTML='<label>'+(found?t('找到牠的時間（當地）','Time found (local)'):t('目擊時間（當地）','Time seen (local)'))+'<input name="seen" type="datetime-local" required></label>'+
    '<label>'+(found?t('你和牠現在在哪裡？','Where are you with the dog?'):t('目擊地點','Where did you see them?'))+'<input name="area" maxlength="48" placeholder="'+t('城市、街道或附近地標','City, street or nearby landmark')+'"></label>'+
    '<small>'+t('可直接填寫地點。選用地圖會從 OpenStreetMap 載入該區地圖。','You can type a place instead. The map loads the selected area from OpenStreetMap.')+'</small>'+
    '<div class="duo"><button type="button">'+t('地圖選點','Drop a pin')+'</button><button type="button">'+t('用目前位置','Use my location')+'</button></div><div id="map"></div><small role="status"></small><button hidden type="button">'+t('移除位置','Remove pin')+'</button>'+
    '<label>'+t('補充留言（選填）','Note (optional)')+'<textarea name="note" maxlength="260" rows="2" placeholder="'+(found?t('例如：我和牠在入口等候。','We’re waiting by the entrance.'):t('牠往哪個方向走？','Which way did they go?'))+'"></textarea></label>'+
    '<label>'+t('現場照片（選填）','Photo (optional)')+'<input type="file" accept="image/*"></label><img hidden id="previewPic" alt="">'+
    '<small>'+(demo?t('按提交才會傳送。預覽測試會暫存最多 48 小時，請勿上傳私人資料。','Sent only when you submit. Preview access lasts up to 48 hours. Use sample data only.'):t('主人可在電郵看到時間、地點和留言。相片及座標只供主人登入後查看。請勿填寫私人資料。','The owner’s email can include the time, place and note. Photos and pins require owner sign-in. Leave out private details.'))+'</small><div role="alert"></div><button class="primary" type="submit">'+(found?t('通知主人','Notify owner'):t('提交線索','Send sighting'))+'</button>';
   step.append(f);step.scrollIntoView({block:'start'});
   const [pin,gps,remove,send]=[...f.querySelectorAll('button')],pane=f.querySelector('#map'),msg=f.querySelector('[role=status]'),err=f.querySelector('[role=alert]'),file=f.querySelector('[type=file]'),pic=f.querySelector('img');
   const now=new Date();f.elements.seen.value=new Date(+now-now.getTimezoneOffset()*60000).toISOString().slice(0,16);
   let point=null,photo='',version=0;
   function choose(p){
    if(!f.isConnected||mode!=='open')return;
    point=p;remove.hidden=!p;msg.textContent=p?t('已標記，點地圖可調整。','Pinned. Tap the map to adjust.')+(p.accuracy?' ±'+Math.round(p.accuracy)+' m':''):t('點選地區逐步放大，再點目擊地點放置標記。','Tap to zoom into the area, then tap the sighting location to pin it.');
    map(pane,p?[p]:[],t,choose);
   }
   pin.onclick=()=>choose(point);remove.onclick=()=>{point=null;pane.replaceChildren();msg.textContent='';remove.hidden=true};
   gps.onclick=()=>{
    const fail=()=>{gps.disabled=false;msg.textContent=t('未能定位，請在地圖選點或填寫地點。','Location unavailable. Drop a pin or enter a place.')};
    if(!navigator.geolocation)return fail();gps.disabled=true;msg.textContent=t('正在定位…','Locating…');
    navigator.geolocation.getCurrentPosition(({coords:c})=>{
     gps.disabled=false;
     if(Math.abs(c.latitude)>85)return fail();
     choose({lat:c.latitude,lng:c.longitude,accuracy:c.accuracy});
    },fail,{timeout:9000,enableHighAccuracy:true});
   };
   file.onchange=async()=>{
    const v=++version;photo='';pic.hidden=true;err.textContent='';send.disabled=true;
    try{if(file.files[0]){const data=await resize(file.files[0]);if(version===v){photo=data;pic.src=data;pic.hidden=false}}}
    catch{file.value='';err.textContent=t('無法處理，請選另一張照片。','Please choose another image.')}
    finally{if(v===version)send.disabled=false}
   };
   f.onsubmit=async e=>{
    e.preventDefault();if(mode!=='open'||send.disabled)return;
    if(gps.disabled){err.textContent=t('請稍候，正在定位。','Please wait for your location.');return}
    const data={found,area:f.elements.area.value.trim(),note:f.elements.note.value.trim(),seen:f.elements.seen.value,point,photo};
    if(!data.area&&!point){err.textContent=t('請填寫地點或在地圖選點。','Enter a place or drop a pin.');return}
    send.disabled=true;file.disabled=true;step.querySelector('.back').disabled=true;err.textContent='';
    try{await api('tip',{id,data,fromDirectory});if(mode==='closed'||!f.isConnected)return;mode='sent';
     root.innerHTML=portrait+'<h1>'+t('謝謝你的幫忙！','Thank you for helping!')+'</h1><p>'+t('主人已可在「線索與地圖」查看你的消息。','The owner can now see your report in Tips & map.')+'</p>'+trial;
    }catch(e){
     if(['404','409','410'].includes(e.message))await refresh();
     if(mode==='closed'||!f.isConnected)return;
     send.disabled=false;file.disabled=false;step.querySelector('.back').disabled=false;
     if(e.message==='429')err.textContent=t('提交過於頻繁，請稍後再試。','Too many reports. Please wait and try again.');
     else if(e.message==='422')err.textContent=t('請檢查時間、地點及照片，再試一次。','Please check the time, location and photo, then retry.');
     else err.textContent=demo?t('未能提交。請稍後再試，示範最多 16 條線索。','Please retry shortly. Demo limit is 16 reports.'):t('未能提交，請稍後再試。','Unable to send. Please try again shortly.');
    }
   };
  }
  timer=setInterval(refresh,15000);
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
  window.addEventListener('pagehide',()=>{
   if(mode==='closed')return;
   generation++;phone='';mode='init';root.textContent='…';
   if(!demo)portrait='';
  });
  document.addEventListener('visibilitychange',refresh);refresh();
 }
 if(document.body.classList.contains('sighting'))visitor();
 return {mount,update,read,url,prepare};
})();
