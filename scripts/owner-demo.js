'use strict';
const $=s=>document.querySelector(s), ui=$('#content'), query=new URLSearchParams(location.search);
const key='tsun.demo.',get=(k,defaultValue)=>JSON.parse(localStorage.getItem(key+k)||'null')??defaultValue;
const escapeHtml=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const initialLang=query.get('lang')||localStorage.getItem(key+'lang')||'zh-Hant';
let en=initialLang==='en',tab=({order:1,merchant:2})[query.get('view')]||0;
const t=(zh,eng)=>en?eng:zh;
const steps=()=>[t('已確認付款','Payment received'),t('已確認設計','Design confirmed'),t('正在製作','In production'),t('品質檢查','Quality check'),t('已寄出','Shipped'),t('已送達','Delivered')];
const hints=()=>[t('我們已收到訂單，下一步會核對設計。','We’ll check your tag design next.'),t('設計已核對，等待製作。','The design is ready for production.'),t('我們正在為 Lucky 製作專屬狗牌。','We’re making Lucky’s personalised tag.'),t('我們正在檢查狗牌外觀和 NFC。','We’re checking the finish and NFC.'),t('包裹已交給速遞公司。','Your parcel is with the courier.'),t('收到狗牌後，請用手機掃描一次，核對聯絡資料。','Tap the tag with your phone to check your contact details.')];
const defaultPhoto='/owner-face.webp',sample={pet_name:'Lucky',owner_name:'Simon',owner_phone:'+852 1234 5678',photo_data:defaultPhoto};
const readProfile=()=>({...sample,...get('public',{})});
const readOrder=()=>get('order',{stage:2,carrier:'',number:'',time:''});
let draft=null,orderDraft=null,photoBusy=false,timer;
function toast(text){clearTimeout(timer);$('#message').textContent=text;timer=setTimeout(()=>$('#message').textContent='',3100)}
function syncDraft(){
 const form=$('form');if(!form)return;
 const values=Object.fromEntries(new FormData(form));
 for(const k in values)values[k]=values[k].trim();
 if(form.id==='owner')draft={...draft,...values};
 if(form.id==='shop')orderDraft={...orderDraft,...values,stage:Number(values.stage)};
}
function switchTab(i){
 if(photoBusy)return;
 syncDraft();tab=i;render();scrollTo(0,0);
}
$('#lang').onclick=()=>{if(photoBusy)return;syncDraft();en=!en;render()};
function render(){
 const locale=en?'en':'zh-Hant';
 localStorage.setItem(key+'lang',locale);document.documentElement.lang=locale;
 const url=new URL(location.href);url.searchParams.set('lang',locale);url.searchParams.set('view',['profile','order','merchant'][tab]);history.replaceState(null,'',url);
 $('#lang').textContent=t('English','中文');
 $('#badge').textContent=t('試用模式 · 僅儲存在此瀏覽器','Demo · This browser only');
 const titles=[t('NFC 檔案','NFC profile'),t('訂單進度','My order'),t('商家試用','Merchant')];
 $('nav').innerHTML=titles.map((v,i)=>'<button aria-pressed="'+(i===tab)+'" class="'+(i===tab?'active':'')+'">'+v+'</button>').join('');
 $('nav').querySelectorAll('button').forEach((button,i)=>button.onclick=()=>switchTab(i));
 const order=readOrder();
 const heading=[t('Lucky 的檔案','Lucky’s profile'),steps()[order.stage],t('更新訂單進度','Update order')][tab];
 document.title=heading+' · 8TSUN8';
 ui.innerHTML='<div class="hero"><div><div class="over">'+['8TSUN8 / NFC','LUCKY / 01','8TSUN8 / SHOP'][tab]+'</div><h1>'+heading+'</h1><p class="sub">'+[t('修改網上資料，狗牌網址不變。','Update details without rewriting the tag.'),t('訂製狗牌 × 1 · 綠藍配色','1 custom tag · Green & blue'),t('示範訂單，顧客不會收到通知。','Demo order. No notifications sent.')][tab]+'</p></div><img src="/assets/lucky-custom-pet-tag-front.webp" alt="Lucky"></div>';
 $('footer').innerHTML=t('僅供試用，請使用虛構資料。','For testing only. Use fictional details.')+'<button class="plain">'+t('重設示範資料','Reset demo')+'</button>';
 $('footer button').onclick=()=>{
  if(photoBusy||!confirm(t('重設試用檔案及訂單？','Reset the demo profile and order?')))return;
  for(const k of ['public','email','order'])localStorage.removeItem(key+k);
  draft=orderDraft=null;render();scrollTo(0,0)
 };
 if(tab===0)edit();else if(tab===1)progress(order);else merchant(order);
}
function field(obj,k,label,type='text',attrs=''){
 const v=escapeHtml(obj[k]);
 const common=' name="'+k+'" '+attrs;
 return '<label>'+label+(type==='long'?'<textarea rows="2" maxlength="300"'+common+'>'+v+'</textarea>':'<input type="'+type+'" value="'+v+'" maxlength="90"'+common+'>')+'</label>';
}
function select(obj,k,label,options){
 return '<label>'+label+'<select name="'+k+'">'+options.map(([v,l])=>'<option value="'+v+'" '+(String(v)===String(obj[k])?'selected':'')+'>'+l+'</option>').join('')+'</select></label>';
}
function edit(){
 draft??={breed:t('中華田園犬','Chinese Village Dog'),...readProfile(),email:get('email','simon@example.com')};
 const p=draft,fieldFor=(...args)=>field(p,...args),optional=t('選填','Optional');
 const phone='inputmode=tel',blank=['',t('未選擇','Not set')];
 ui.insertAdjacentHTML('beforeend',`<form id="owner" autocomplete="off">
 <section><div class="photo"><img id="avatar" alt="Lucky" src="${escapeHtml(p.photo_data)}"><div><label class="button" for="file">${t('更換照片','Change photo')}</label><input hidden style="display:none" type="file" accept="image/*" id="file"><button class="plain" type="button" id="remove">${t('還原','Reset')}</button></div></div>
 ${fieldFor('owner_name',t('主人稱呼','Owner name'))}
 ${fieldFor('owner_phone',t('聯絡電話 *','Phone *'),'tel',phone+' required')}
 <small>${t('此號碼會公開顯示。實體狗牌上的刻字不會改變。','Shown on the public profile. The printed number stays unchanged.')}</small>
 ${fieldFor('owner_message',t('給拾獲者的話','Message for the finder'),'long')}
 ${select(p,'profile_language',t('掃描時顯示的語言','Language when scanned'),[['',t('跟隨目前語言','Use current language')],['zh-Hant','中文'],['en','English']])}
 </section>
 <details><summary>${t('備用聯絡人','Backup contact')} <small>· ${optional}</small></summary>
 ${fieldFor('backup_owner_name',t('稱呼','Name'))}${fieldFor('backup_phone',t('備用電話','Backup phone'),'tel',phone)}</details>
 <details><summary>${t('更多寵物資料','More pet details')} <small>· ${optional}</small></summary>
 ${fieldFor('breed',t('犬種','Breed'),'text','placeholder="'+t('中華田園犬','Chinese Village Dog')+'"')}
 ${fieldFor('birth_date',t('出生日期','Date of birth'),'date','max="'+new Date(Date.now()+28800000).toISOString().slice(0,10)+'"')}
 ${select(p,'gender',t('性別','Sex'),[blank,['male',t('男孩','Male')],['female',t('女孩','Female')]])}
 ${select(p,'neutered',t('絕育情況','Neuter status'),[blank,['neutered',t('已絕育','Neutered')],['not neutered',t('未絕育','Not neutered')]])}
 ${fieldFor('coat_marks',t('毛色與明顯特徵','Colour and markings'))}
 ${fieldFor('diet',t('飲食、過敏與健康提醒','Diet, allergies and health notes'),'long')}
 ${fieldFor('personality',t('性格及相處提示','Temperament and handling'),'long')}
 </details>
 <section><h2>${t('私人通知設定','Private notifications')}</h2>
 ${fieldFor('email',t('掃描通知電郵 *','Scan alert email *'),'email','required')}
 <small>${t('僅供主人接收通知，拾獲者看不到。試用不會寄信。','Hidden from finders. This preview does not send email.')}</small></section>
 <div class="bar"><a class="button" href="/lucky-nfc.html" id="scan">${t('查看已存檔案','View saved profile')}</a><button class="primary" id="save">${t('儲存修改','Save changes')}</button></div></form>`);
 const form=$('#owner');
 $('#remove').onclick=()=>{if(!photoBusy)$('#avatar').src=draft.photo_data=defaultPhoto};
 $('#file').onchange=async e=>{
  const file=e.target.files[0];if(!file||photoBusy)return;
  photoBusy=true;$('#save').disabled=true;
  const src=URL.createObjectURL(file);
  try{
   const img=new Image();img.src=src;await img.decode();
   const c=document.createElement('canvas');c.width=c.height=600;
   const size=Math.min(img.width,img.height);
   const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,600,600);ctx.drawImage(img,(img.width-size)/2,(img.height-size)/2,size,size,0,0,600,600);
   $('#avatar').src=draft.photo_data=c.toDataURL('image/jpeg',.85)
  }catch{toast(t('無法讀取照片，請換一張。','Try a different image.'))}
  finally{URL.revokeObjectURL(src);photoBusy=false;$('#save').disabled=false;e.target.value=''}
 };
 form.addEventListener('invalid',e=>{const details=e.target.closest('details');if(details)details.open=true},true);
 form.onsubmit=e=>{
  e.preventDefault();if(photoBusy)return;syncDraft();
  for(const k of ['owner_phone','backup_phone']){
   if(k==='backup_phone'&&!draft[k])continue;
   if(!/^\+?\d{6,15}$/.test(draft[k].replace(/[ ().-]/g,''))){
    const input=form.elements[k];if(input.closest('details'))input.closest('details').open=true;input.focus();toast(t('請檢查電話號碼。','Check the phone number.'));return
   }
  }
  const {email,...profile}=draft;
  profile.profile_language||=document.documentElement.lang;
  try{
   localStorage.setItem(key+'public',JSON.stringify(profile));localStorage.setItem(key+'email',JSON.stringify(email));
  }catch{return toast(t('未能儲存，請檢查瀏覽器空間。','Check browser storage and retry.'))}
  draft=null;render();scrollTo(0,0);
  $('.hero').insertAdjacentHTML('afterend','<section class="note" role="status"><b>'+t('已儲存 · NFC 網址保持不變','Saved · Same NFC link')+'</b><br><small>/lucky-nfc.html</small><a class="button full primary" href="/lucky-nfc.html">'+t('查看拾獲者畫面','See what the finder sees')+' →</a></section>');
 }
}
function progress(o){
 const date=o.time?new Date(o.time).toLocaleString(en?'en-GB':'zh-HK',{timeZone:'Asia/Hong_Kong',dateStyle:'medium',timeStyle:'short'}):'';
 ui.insertAdjacentHTML('beforeend',`<section><div class="row"><b>${t('訂單進度','Order progress')}</b><span class="over">${o.stage+1} / 6</span></div>
 <ol>${steps().map((v,i)=>'<li class="'+(i<o.stage?'done':i===o.stage?'current':'')+'"><i>'+(i<o.stage?'✓':i+1)+'</i><div>'+v+(i===o.stage?'<small>'+hints()[i]+'</small>':'')+'</div></li>').join('')}</ol>
 ${date?'<hr><small>'+t('更新時間 ','Updated ')+date+' · HKT</small>':''}
 </section>
 <section><h2>${t('物流資料','Shipping details')}</h2>
 ${o.stage<4?'<p class="sub">'+t('寄出後可在這裡查看速遞公司和運單號碼。','The carrier and tracking number will appear here after dispatch.')+'</p>':'<div id="track"><b>'+escapeHtml(o.carrier)+'</b><br>'+escapeHtml(o.number)+'</div><button class="full" id="copy">'+t('複製運單號碼','Copy tracking number')+'</button>'}
 </section><button class="primary full" id="goProfile">${t('管理 NFC 檔案','Manage NFC profile')}</button>`);
 $('#goProfile').onclick=()=>switchTab(0);
 if($('#copy'))$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(o.number);toast(t('已複製','Copied'))}catch{toast(t('請長按運單號碼複製。','Press and hold the number to copy.'))}};
}
function merchant(o){
 orderDraft??={...o};const d=orderDraft;
 ui.insertAdjacentHTML('beforeend',`<form id="shop" autocomplete="off"><section><div class="row"><b>Lucky × 1</b><small>${steps()[o.stage]}</small></div>
 ${select(d,'stage',t('訂單狀態','Order status'),steps().map((s,i)=>[i,s]))}
 <div id="shipping">
 ${field(d,'carrier',t('速遞公司','Carrier'),'text','placeholder="SF Express"')}
 ${field(d,'number',t('運單號碼','Tracking number'),'text','placeholder="DEMO-888"')}
 <button id="fill" class="plain" type="button">${t('填入示範運單','Use sample tracking details')}</button></div>
 <p class="note">${t('儲存後可切換至「訂單進度」，查看顧客畫面。送達狀態由商家手動確認。','Save to update My order. Delivery is confirmed manually in this preview.')}</p>
 <button class="primary full">${t('儲存並查看顧客畫面','Save and view as customer')}</button></section></form>`);
 const f=$('#shop').elements;
 function toggle(){
  const visible=+f.stage.value>=4;$('#shipping').hidden=!visible;
  f.carrier.required=f.number.required=visible;
 }
 toggle();f.stage.onchange=toggle;
 $('#fill').onclick=()=>{f.carrier.value='SF Express';f.number.value='DEMO-888'};
 $('#shop').onsubmit=e=>{
  e.preventDefault();syncDraft();
  if(orderDraft.stage>=4&&(!orderDraft.carrier||!orderDraft.number))return toast(t('請填寫物流資料','Enter shipping details'));
  try{localStorage.setItem(key+'order',JSON.stringify({...orderDraft,time:Date.now()}))}catch{return toast(t('未能儲存','Unable to save'))}
  orderDraft=null;tab=1;render();scrollTo(0,0);toast(t('已更新示範訂單','Demo order updated'));
 }
}
window.addEventListener('storage',e=>{if(e.key===key+'order'&&tab===1)render()});
window.addEventListener('pageshow',e=>{if(e.persisted&&tab===1)render()});
render();
