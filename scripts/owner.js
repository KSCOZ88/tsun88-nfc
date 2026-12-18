'use strict';
const $=s=>document.querySelector(s),ui=$('#content'),query=new URLSearchParams(location.search);
const escapeHtml=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const t=(zh,eng)=>en?eng:zh;
let en=query.get('lang')==='en',id=query.get('order')||'',state=null;
const admin=query.get('staff')==='1';
let tab=admin&&query.get('view')==='merchant'?2:query.get('view')==='order'?1:0;
const locale=()=>en?'en':'zh-Hant';
let busy=false,challenge=false,loginEmail='',newEmail='';
const name=()=>state.pet?.pet_name||t('寵物','Your pet');
const photo=()=>/^data:image\/(png|webp|jpeg);base64,/i.test(state.pet?.photo_data)?state.pet.photo_data:'/assets/8tsun8-icon.png';
const fields=['owner_phone','owner_name','backup_phone','backup_owner_name','clinic','clinic_phone','location','owner_message','gender','neutered','breed','birth_date','coat_marks','diet','personality','profile_language'];
async function request(action,data={}){
 const res=await fetch('/api/order-email?hub=1',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,action,merchant:admin,slug:state?.slug,lang:locale(),...data})});
 const r=await res.json();
 if(!res.ok)throw Error(r.error);return r;
}
async function run(fn){
 if(busy||photoBusy)return;
 busy=true;$('main').inert=true;
 try{await fn()}catch(e){
  const messages={
   missing:t('請核對訂單編號及下單電郵。如仍未能登入，請聯絡客服。','Check the order ID and original email, or contact support.'),
   login:t('請用下單電郵驗證身分。','Verify your original order email.'),
   merchant:t('請先登入商家後台。','Sign in to the merchant dashboard first.'),
   code:t('驗證碼錯誤或已過期。','Incorrect or expired code.'),
   stale:t('檔案已在其他裝置更新，請重新載入。','Profile changed elsewhere. Reload before editing.'),
   slow:t('請相隔一分鐘再試，每小時最多發送 5 次。','Wait one minute. Up to 5 codes per hour.'),
   invalid:t('請檢查輸入的資料。','Check your entries.')
  };
  if(e.message==='login'&&!state)return;
  if(['login','merchant'].includes(e.message)){state=draft=orderDraft=null;challenge=false;render()}
  const text=messages[e.message]||t('未能完成，請重試。','Could not complete this request. Please retry.');
  if($('#error'))$('#error').textContent=text;else toast(text);
 }finally{busy=false;$('main').inert=false}
}
async function refresh(slug){
 state=await request('read',slug?{slug}:{});
 draft=null;if(!slug)orderDraft=null;newEmail='';render()
}
function login(){
 $('nav').innerHTML='';$('#ref').textContent='';
 $('footer').innerHTML='<a href="https://wa.me/85295114233">'+t('WhatsApp 客服','WhatsApp support')+'</a>';
 if(admin){
  ui.innerHTML='<section><a href="/merchant/orders">'+t('登入商家後台','Merchant sign in')+'</a><p id="error" role="alert"></p></section>';return
 }
 if(tab===1) $('footer').innerHTML+=`<div><a style="display:inline-block;padding:12px 16px" href="/?lang=${locale()}">${t('返回首頁','Back to home')}</a></div>`;
 ui.innerHTML=`<section><h1>${tab?t('查詢訂單進度','Track my order'):t('管理 NFC 檔案','Manage NFC profile')}</h1>
 <p class="sub">${t('請使用訂單確認信中的訂單編號和下單電郵。','Use the order ID in your confirmation and the original order email.')}</p>
 <form id="access">${field({id},'id',t('訂單編號','Order ID'),'text','required '+(challenge?'readonly':''))}
 ${field({email:loginEmail},'email',t('下單電郵','Order email'),'email','required '+(challenge?'readonly':''))}
 ${challenge?'<p class="note">'+t('已寄出驗證碼，10 分鐘內有效。','Code sent. It expires in 10 minutes.')+'</p>'+otp():''}
 <p id="error" role="alert" style="color:#a33324"></p>
 <button class="primary full">${challenge?t('驗證並開啟','Verify and open'):t('發送驗證碼','Send code')}</button>
 ${challenge?'<button type="button" id="restart" class="plain">'+t('更改資料或重新發送','Edit details or resend')+'</button>':''}</form></section>`;
 $('#access').onsubmit=e=>{
  e.preventDefault();const f=new FormData(e.target);
  id=f.get('id').trim();loginEmail=f.get('email').trim();
  run(async()=>{
   await request(challenge?'verify':'request',{email:loginEmail,code:f.get('code')});
   if(challenge){challenge=false;await refresh()}else{challenge=true;login();$('[name=code]').focus()}
  });
 };
 if($('#restart'))$('#restart').onclick=()=>{challenge=false;login()};
}
function otp(){return field({},'code',t('8 位驗證碼','8-digit code'),'text','inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{8}" required')}
function render(){
 document.documentElement.lang=locale();$('#lang').textContent=t('English','中文');
 $('#badge').textContent=admin?t('商家管理','Merchant'):t('主人專區','Owner access');
 if(!state){document.title='8TSUN8';login();return}
 const url=new URL(location.href);url.searchParams.set('lang',locale());url.searchParams.set('order',id);url.searchParams.set('view',['profile','order','merchant'][tab]);history.replaceState({},'',url);
 $('#ref').textContent='#'+id;
 const titles=[t('NFC 檔案','NFC profile'),t('訂單進度','My order')];
 if(admin)titles.push(t('更新進度','Update'));
 $('nav').innerHTML=titles.map((v,i)=>'<button aria-pressed="'+(i===tab)+'" class="'+(i===tab?'active':'')+'">'+v+'</button>').join('');
 $('nav').querySelectorAll('button').forEach((button,i)=>button.onclick=()=>switchTab(i));
 const order=state.order;
 const heading=[t('寵物檔案','Pet profile'),steps()[order.stage],t('更新訂單進度','Update order')][tab];
 document.title=heading+' · 8TSUN8';
 ui.innerHTML='<div class="hero"><div><div class="over">8TSUN8 / '+(tab?'ORDER':'NFC')+'</div><h1>'+heading+'</h1><p>'+escapeHtml(state.links.map(x=>x.name).join(' · '))+'</p></div><img style="border-radius:50%;aspect-ratio:1;object-fit:cover;transform:none" src="'+escapeHtml(photo())+'" alt=""></div>';
 $('footer').innerHTML=admin?'<a href="/merchant/orders?order='+encodeURIComponent(id)+'">'+t('返回訂單','Back to order')+'</a>':'<button id="logout" class="plain">'+t('登出','Sign out')+'</button>';
 if(!admin)$('#logout').onclick=()=>run(async()=>{await request('logout');location.replace('/owner.html?lang='+locale())});
 if(tab===1)return progress(order);
 if(tab===2&&admin)return merchant(order);
 if(!state.pet){
  ui.insertAdjacentHTML('beforeend','<section>'+t('暫無可編輯的檔案。新訂單請稍後再試，舊狗牌請聯絡客服核對。','No editable profile yet. For new orders, try again shortly. For older tags, contact support.')+' <a href="https://wa.me/85295114233">WhatsApp</a></section>');return;
 }
 if(state.links.length>1){
  ui.insertAdjacentHTML('beforeend',select(state,'slug',t('選擇狗牌','Choose tag'),state.links.map((x,i)=>[x.slug,(i+1)+' · '+escapeHtml(x.name)])));
  $('[name=slug]').onchange=e=>chooseTag(e.target);
 }
 edit();
}
// Shared controls
const steps=()=>[state.offline?t('已收到訂單','Order received'):t('已確認付款','Payment received'),t('已確認設計','Design confirmed'),t('正在製作','In production'),t('品質檢查','Quality check'),t('已寄出','Shipped'),t('已送達','Delivered')];
const hints=()=>[t('我們已收到訂單，下一步會核對設計。','We’ll check your tag design next.'),t('設計已核對，等待製作。','The design is ready for production.'),t('我們正在製作你的專屬狗牌。','We’re making your personalised tag.'),t('我們正在檢查狗牌外觀和 NFC。','We’re checking the finish and NFC.'),t('包裹已交給速遞公司。','Your parcel is with the courier.'),t('收到狗牌後，請用手機掃描一次，核對聯絡資料。','Tap the tag with your phone to check your contact details.')];
let draft=null,orderDraft=null,photoBusy=false,timer;
function toast(text){clearTimeout(timer);$('#message').textContent=text;timer=setTimeout(()=>$('#message').textContent='',3100)}
function syncDraft(){
 const form=$('form');if(!form)return;
 const values=Object.fromEntries(new FormData(form));
 for(const k in values)values[k]=values[k].trim();
 if(form.id==='owner')draft={...draft,...values};
 if(form.id==='shop')orderDraft={...orderDraft,...values,stage:Number(values.stage)};
}
function chooseTag(select){
 const next=select.value;
 // Stay on the current tag until its replacement is actually loaded.
 select.value=state.slug;
 if(busy||photoBusy||next===state.slug)return;
 syncDraft();
 const changed=draft.photo_data!==photo() || draft.email!==state.email ||
  fields.some(key=>String(draft[key]??'').trim()!==String(state.pet[key]??'').trim());
 if(changed&&!window.confirm(t('此狗牌的修改尚未儲存。要放棄修改並切換狗牌嗎？','This tag has unsaved changes. Discard them and switch tags?')))return;
 return run(()=>refresh(next));
}
function switchTab(i){
 if(photoBusy||busy)return;
 syncDraft();tab=i;render();scrollTo(0,0);
 if(i===1)run(async()=>{const next=await request('read');state.order=next.order;render()});
}
$('#lang').onclick=()=>{if(photoBusy||busy)return;if(state)syncDraft();else if($('#access')){id=$('[name=id]').value;loginEmail=$('[name=email]').value}en=!en;render()};
function field(obj,k,label,type='text',attrs=''){
 const v=escapeHtml(obj[k]);
 const common=' name="'+k+'" '+attrs;
 return '<label>'+label+(type==='long'?'<textarea rows="2" maxlength="1000"'+common+'>'+v+'</textarea>':'<input type="'+type+'" value="'+v+'" maxlength="254"'+common+'>')+'</label>';
}
function select(obj,k,label,options){
 return '<label>'+label+'<select name="'+k+'">'+options.map(([v,l])=>'<option value="'+v+'" '+(String(v)===String(obj[k])?'selected':'')+'>'+l+'</option>').join('')+'</select></label>';
}
function edit(){
 draft??={...state.pet,photo_data:photo(),email:state.email};
 const p=draft,fieldFor=(...args)=>field(p,...args);
 const phone='inputmode=tel',blank=['',t('未選擇','Not set')];
 ui.insertAdjacentHTML('beforeend',`<form id="owner" autocomplete="off">
<section class="groups"><details><summary>${t("寵物資料","Pet details")}<span>5</span></summary>
 <div class="photo"><img id="avatar" alt="" src="${escapeHtml(p.photo_data)}"><div><label class="button" for="file">${t('更換照片','Change photo')}</label><input hidden style="display:none" type="file" accept="image/*" id="file"><button class="plain" type="button" id="remove">${t('還原','Reset')}</button></div></div>
 ${fieldFor('breed',t('犬種','Breed'),'text','placeholder="'+t('例如：金毛尋回犬','e.g. Golden Retriever')+'"')}
 ${select(p,'gender',t('性別','Sex'),[blank,['male',t('男孩','Male')],['female',t('女孩','Female')]])}
 ${fieldFor('birth_date',t('出生日期','Date of birth'),'date','max="'+new Date(Date.now()+28800000).toISOString().slice(0,10)+'"')}
 ${fieldFor('coat_marks',t('毛色與明顯特徵','Colour and markings'))}
</details>
<details><summary>${t("聯絡方式","Contacts")}<span>5</span></summary>
 ${fieldFor('owner_name',t('主人稱呼','Owner name'))}
 ${fieldFor('owner_phone',t('聯絡電話 *','Phone *'),'tel',phone+' required')}
 <small>${t('此號碼會公開顯示。實體狗牌上的刻字不會改變。','Shown on the public profile. The printed number stays unchanged.')}</small>
 ${fieldFor('backup_owner_name',t('備用聯絡人','Backup contact'))}${fieldFor('backup_phone',t('備用電話','Backup phone'),'tel',phone)}
 ${fieldFor('location',t('常在地區（公開，請勿填寫住址）','Area (public, omit your address)'))}
</details>
<details><summary>${t("健康與生活","Health & care")}<span>5</span></summary>
 ${select(p,'neutered',t('絕育情況','Neuter status'),[blank,['neutered',t('已絕育','Neutered')],['not neutered',t('未絕育','Not neutered')]])}
 ${fieldFor('diet',t('飲食、過敏與健康提醒','Diet, allergies and health notes'),'long')}
 ${fieldFor('personality',t('性格及相處提示','Temperament and handling'),'long')}
 ${fieldFor('clinic',t('獸醫診所','Vet clinic'))}
 ${fieldFor('clinic_phone',t('診所電話','Clinic phone'),'tel')}
</details>
<details><summary>${t("留言與設定","Message & settings")}<span>2</span></summary>
 ${fieldFor('owner_message',t('給拾獲者的話','Message for the finder'),'long')}
 ${select(p,'profile_language',t('掃描時顯示的語言','Language when scanned'),[['',t('跟隨目前語言','Use current language')],['zh-Hant','中文'],['en','English']])}
</details>
</section>
 <section><h2>${t('私人通知設定','Private notifications')}</h2>
 ${fieldFor('email',t('掃描通知電郵 *','Scan alert email *'),'email','required')}
 <small>${t('僅供主人接收通知，拾獲者看不到。更改後須驗證新地址。登入仍使用下單電郵。','Hidden from finders. Verify a new address before saving. Your original order email remains your login.')}</small><div id="challenge"></div></section>
 <div class="bar"><a class="button" target="_blank" rel="noopener noreferrer" href="${escapeHtml(state.links.find(x=>x.slug===state.slug).url)}" id="scan">${t('查看已存檔案','View saved profile')}</a><button class="primary" id="save">${t('儲存修改','Save changes')}</button></div></form>`);
 const form=$('#owner');
 window.TsunProfileUrl?.bindOwnerView?.($('#scan'));
 window.TsunBirthDate?.attach(form.elements.birth_date);
 if(newEmail)$('#challenge').innerHTML=otp();
 form.elements.email.oninput=()=>{newEmail='';$('#challenge').innerHTML=''};
 $('#remove').onclick=()=>{if(!photoBusy)$('#avatar').src=draft.photo_data=photo()};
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
  run(async()=>{
   const email=draft.email.toLowerCase();
   if(email!==state.email.toLowerCase()&&newEmail!==email){
    await request('notify',{email});newEmail=email;
    $('#challenge').innerHTML='<p class="note">'+t('驗證碼已發送至新電郵，請輸入後再儲存。','Enter the code sent to your new address and save again.')+'</p>'+otp();
    $('#challenge').scrollIntoView({block:'center'});return;
   }
   const data=Object.fromEntries(fields.map(k=>[k,draft[k]||'']));
   data.profile_language||=locale();
   if(draft.photo_data!==photo())data.photo_data=draft.photo_data;
   state=await request('save',{email,code:draft.code,data,version:state.pet.updated_at});
   newEmail='';draft=null;render();scrollTo(0,0);
   $('.hero').insertAdjacentHTML('afterend','<div class="note" role="status">'+t('已更新，原有 NFC 網址保持不變。','Saved. Your NFC link is unchanged.')+'</div>');
  })
 }
}
function parcelTime(o,i){
 const stamp=o.history?.find(h=>h.stage===i)?.time;
 return stamp?'<small style="display:block">'+new Date(stamp).toLocaleString(en?'en-GB':'zh-HK',{timeZone:'Asia/Hong_Kong',dateStyle:'medium',timeStyle:'short'})+' HKT</small>':'';
}
function progress(o){
 const trackingUrl=o.stage>=4?ParcelView.tracking(o.carrier,o.number,en):'';
 const notice={sent:t('發貨電郵已寄出','Shipping email sent'),sending:t('正在寄送，請於 5 分鐘後重新整理核對。','Sending. Refresh in 5 minutes to check.'),unconfirmed:t('發貨電郵寄送結果未確認。請在「更新進度」核對。','Email delivery unconfirmed. Open Update to check.'),failed:t('進度已儲存，電郵未能寄出。請在更新頁重試。','Progress saved. Email failed. Retry under Update.')};
 const date=o.time?new Date(o.time).toLocaleString(en?'en-GB':'zh-HK',{timeZone:'Asia/Hong_Kong',dateStyle:'medium',timeStyle:'short'}):'';
 ui.insertAdjacentHTML('beforeend',`<section><div class="row"><b>${t('訂單進度','Order progress')}</b><span class="over">${o.stage+1} / 6</span></div>
 <ol>${steps().map((v,i)=>'<li class="'+(i<o.stage?'done':i===o.stage?'current':'')+'"><i>'+(i<o.stage?'✓':i+1)+'</i><div>'+v+parcelTime(o,i)+(i===o.stage?'<small>'+hints()[i]+'</small>':'')+'</div></li>').join('')}</ol>
 ${date?'<hr><small>'+t('更新時間 ','Updated ')+date+' · HKT</small>':''}
 </section>
 <section><h2>${t('物流資料','Shipping details')}</h2>
 ${o.stage<4?'<p class="sub">'+t('寄出後可在這裡查看速遞公司和運單號碼。','The carrier and tracking number will appear here after dispatch.')+'</p>':'<div id="track"><b>'+escapeHtml(o.carrier)+'</b><br>'+escapeHtml(o.number)+'</div><button class="full" id="copy">'+t('複製運單號碼','Copy tracking number')+'</button>'}
 ${trackingUrl?'<a class="primary full button" style="display:flex;margin-top:10px" id="parcelTrack" target="_blank" rel="noreferrer" href="'+escapeHtml(trackingUrl)+'">'+t('追蹤包裹','Track my order')+' ↗</a><small style="display:block;margin-top:8px">'+t('如有需要，請在速遞網站輸入運單號碼。','Enter the tracking number if the carrier asks.')+'</small>':''}
 ${admin&&notice[o.notice]?'<p role="status">'+notice[o.notice]+'</p>':''}
 </section><button class="primary full" id="goProfile">${t('管理 NFC 檔案','Manage NFC profile')}</button>`);
 $('#goProfile').onclick=()=>switchTab(0);
 if($('#copy'))$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(o.number);toast(t('已複製','Copied'))}catch{toast(t('請長按運單號碼複製。','Press and hold the number to copy.'))}};
}
function merchant(o){
 orderDraft??={...o};const d=orderDraft;
 const recovery=o.notice==='unconfirmed'&&o.noticeAttempt;
 ui.insertAdjacentHTML('beforeend',`<form id="shop" autocomplete="off"><section><div class="row"><b>${escapeHtml(state.links.map(x=>x.name).join(' · '))}</b><small>${steps()[o.stage]}</small></div>
 ${select(d,'stage',t('訂單狀態','Order status'),steps().map((s,i)=>[i,s]))}
 <div id="shipping">
 ${field(d,'carrier',t('速遞公司','Carrier'),'text','placeholder="SF Express" list="parcelCarriers"')}
 ${field(d,'number',t('運單號碼','Tracking number'),'text','placeholder="SF…"')}
<datalist id="parcelCarriers"><option>SF Express</option><option>Hongkong Post</option><option>DHL</option><option>UPS</option><option>FedEx</option></datalist>
 <small id="carrierTip"></small>
 <p id="noticeTip" class="note"></p>
 ${recovery?`<div id="noticeRecovery" hidden>
  <p class="note" role="status">${t('發貨電郵寄送結果未確認。請先在「已寄出」郵件核對此訂單及運單號碼，以免重複寄送。','Delivery unconfirmed. Check Sent mail for this order and tracking number to avoid sending twice.')}</p>
  <button type="button" class="full" id="noticeVerified">${t('已確認寄出，只更新紀錄','Already sent · Update record only')}</button>
  ${o.stage===4?'<button type="button" class="full" id="noticeResend">'+t('確認未寄出，重新寄送','Not sent · Resend email')+'</button>':''}
 </div>`:''}
</div>
 <p class="note">${t('儲存後可切換至「訂單進度」，查看顧客畫面。送達狀態由商家手動確認。','Save to update My order. Delivery is confirmed manually by the merchant.')}</p>
 <button class="primary full">${t('儲存並查看顧客畫面','Save and view as customer')}</button></section></form>`);
 const f=$('#shop').elements;
 function toggle(){
  const visible=+f.stage.value>=4;$('#shipping').hidden=!visible;
  f.carrier.required=f.number.required=visible;
  $('#carrierTip').textContent=visible&&f.carrier.value&&!ParcelView.tracking(f.carrier.value,'1',en)?t('此速遞公司暫不支援直達連結，顧客仍可複製運單號碼。','This carrier has no direct link. Customers can copy the tracking number.'):'';
  const same=o.carrier===f.carrier.value.trim()&&o.number===f.number.value.trim();
  const showRecovery=recovery&&same&&+f.stage.value===o.stage;
  if(recovery)$('#noticeRecovery').hidden=!showRecovery;
  $('#noticeTip').hidden=!!showRecovery;
  $('#noticeTip').textContent=+f.stage.value!==4?'':same&&o.notice==='sent'?t('此運單已發送通知，不會重複寄送。','Already notified for this shipment. No duplicate email.'):same&&o.notice==='failed'?t('上次發送失敗，儲存以重新寄送。','Email failed. Save to retry.'):same&&o.notice==='sending'?t('正在寄送，請於 5 分鐘後重新整理核對。','Sending. Refresh in 5 minutes to check.'):t('儲存「已寄出」後，系統會按下單語言寄出發貨電郵。請先核對運單資料。','Saving Shipped emails the customer in their order language. Check the tracking details first.');
 }
 toggle();f.stage.onchange=f.carrier.oninput=f.number.oninput=toggle;
 if(recovery){
  const resolveNotice=action=>{
   const question=action==='resend'
    ?t('已核對「已寄出」郵件，確定要向顧客重寄發貨電郵嗎？','Have you checked Sent mail and confirmed the customer needs another email?')
    :t('已確認電郵寄出嗎？只會更新紀錄。','Confirm the email was sent? This only updates the record.');
   if(!confirm(question))return;
   const data={stage:o.stage,carrier:o.carrier,number:o.number};
   run(async()=>{
    state=await request('ship',{data,retry:{action,attempt:o.noticeAttempt}});
    orderDraft=null;tab=1;render();scrollTo(0,0);
   });
  };
  $('#noticeVerified').onclick=()=>resolveNotice('verified');
  if($('#noticeResend'))$('#noticeResend').onclick=()=>resolveNotice('resend');
 }
 $('#shop').onsubmit=e=>{
  e.preventDefault();syncDraft();
  if(orderDraft.stage>=4&&(!orderDraft.carrier||!orderDraft.number))return toast(t('請填寫物流資料','Enter shipping details'));
  run(async()=>{state=await request('ship',{data:orderDraft,retry:o.notice==='failed'});orderDraft=null;tab=1;render();scrollTo(0,0);toast(t('進度已更新','Order updated'))});
 }
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
render();
if(id)run(()=>refresh());
