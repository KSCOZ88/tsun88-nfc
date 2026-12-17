(()=>{
'use strict';
const $=s=>document.querySelector(s),root=$('article'),view=document.body.dataset.view,token=location.hash.slice(1);
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let en=new URLSearchParams(location.search).get('lang')==='en',t=(zh,eng)=>en?eng:zh,lang=()=>en?'en':'zh-Hant';
let busy=false,screen='',customer={},orders=[],item={},info={},pic='',link='',intent='',email='',rating=0,items=[],more=false;
const val=k=>$('#'+k)?.value.trim()||'',button=(a,title,main=false)=>'<button type="button" data-act="'+a+'" class="'+(main?'primary':'')+'">'+title+'</button>',submit=x=>'<button class=primary type=submit>'+x+'</button>';
const field=(id,title,v='',type='text',extra='')=>'<label>'+title+'<input required id="'+id+'" value="'+esc(v)+'" type="'+type+'" '+extra+'></label>';
const photo=v=>v?'<img class=photo alt="" src="'+esc(v)+'">':'';
const picker=()=>'<div id=photo>'+photo(pic)+'</div><label>'+t('選擇照片（可選）','Choose a photo (optional)')+'<input id=file type=file accept="image/*"></label><div id=remove '+(pic?'':'hidden')+'>'+button('remove',t('移除照片','Remove photo'))+'</div>';
function card(r){return '<section class=review>'+photo(r.pic)+'<b>'+esc(r.name)+' · '+esc(r.breed)+'</b><div style="color:#996100">'+'★'.repeat(r.rating)+'☆'.repeat(5-r.rating)+'</div><p>'+esc(r.words)+'</p><small>'+t('已核實購買','Verified purchase')+' · '+new Date(r.date).toLocaleDateString(lang())+'</small></section>'}
const state=v=>({pending:t('待審核','Pending'),published:t('已公開','Published'),returned:t('未公開','Unpublished')})[v]||'';
async function api(action,params={}){
 const r=await fetch('/api/order-email?family=1',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({action,lang:lang(),token:view==='customer'?token:undefined,...params})});
 const data=await r.json();if(!r.ok)throw Error(data.error);return data
}
async function run(fn){
 if(busy)return;busy=true;$('#err').textContent='';$('#progress').textContent=t('處理中…','Working…');
 try{await fn()}catch(e){
 const messages={merchant:t('請先登入商家後台。','Sign in as a merchant first.'),missing:t('連結無效或已過期，請向 8TSUN8 索取新邀請。','This link is unavailable or expired. Request a new invitation.'),email:t('請核對客戶電郵，或聯絡 8TSUN8。','Check the customer email or contact 8TSUN8.'),slow:t('請稍後再試。每分鐘可發送一次，每小時最多五次。','Wait before retrying. One code per minute, five per hour.'),code:t('驗證碼錯誤或已過期。','Incorrect or expired code.'),invalid:t('請核對表格內容及照片。','Check your details and photo.'),login:t('請重新驗證電郵。','Please verify your email again.'),stale:t('資料已更新，請重新載入。','The details have changed. Reload the page.'),photo:t('請選擇較小的 JPG 或 PNG。','Choose a smaller JPG or PNG.')};
 if(e.message==='login'){customer.valid=false;show('email')}
 $('#err').textContent=messages[e.message]||t('暫時無法完成，請稍後重試。','Temporarily unavailable. Please retry.');
 if(e.message==='merchant')$('#err').innerHTML+='<a href="/merchant">'+t('登入','Sign in')+'</a>';
 if(['stale','unavailable'].includes(e.message)||!screen)$('#err').innerHTML+=button('reload',t('重新載入','Reload'));
 }finally{busy=false;$('#progress').textContent=''}
}
function show(name){screen=name;render();scrollTo(0,0)}
function render(){
 document.documentElement.lang=lang();$('#lang').textContent=t('EN','中文');
 const pet=esc(customer.pet),back=button('back','← '+t('返回','Back')).replace('class=""','class="back"');
 let h=view==='customer'&&screen!=='welcome'?back:'';
 $('footer').innerHTML=view==='merchant'?'<a href="/merchant">'+t('商家後台','Merchant dashboard')+'</a>':view==='gallery'?'<a href="/">'+t('返回首頁','Home')+'</a>':'';
 if(screen==='welcome'){
 h='<div class=welcome><div class=paw>🐾</div><small>8TSUN8 FAMILY</small><h1>'+t(pet+' 的主人，你好！','Hello, '+pet+'’s human!')+'</h1><p>'+t('多謝你為 '+pet+' 選擇 8TSUN8。','Thank you for choosing 8TSUN8 for '+pet+'.')+'</p>'+button('activate',customer.active?t('管理我的 NFC 檔案','Manage my NFC profile'):t('激活我的寵物名牌','Activate my pet tag'),true)+button('review',t('分享我的使用體驗','Share my experience'))+'<p class=note>'+t('毋須先激活名牌，也可以直接寫評價。','You can leave a review before activating your tag.')+'</p></div>'
 }
 if(screen==='email'||screen==='code'){
 const code=screen==='code';
 h+='<h1>'+t('驗證電郵','Verify your email')+'</h1><p>'+t('請使用邀請登記的電郵。','Use the email registered for this invitation.')+'</p><form>'+field('email',t('電郵','Email'),email,'email',code?'readonly':'maxlength=254 autocomplete=email')+(code?field('code',t('8 位數驗證碼（10 分鐘內有效）','8-digit code (valid for 10 minutes)'),'','text','inputmode=numeric autocomplete=one-time-code maxlength=8 pattern="[0-9]{8}"')+submit(t('驗證並繼續','Verify and continue'))+button('resend',t('重新發送','Resend code')):submit(t('發送驗證碼','Send code')))+'</form>'
 }
 if(screen==='profile')h+='<h1>'+t('激活 '+pet+' 的名牌','Activate '+pet+'’s tag')+'</h1><p>'+t('確認後，以下姓名及電話會顯示在公開檔案。掃描通知將發送至 ','Your name and number will appear on the public profile. Scan alerts will go to ')+esc(info.email)+'</p><form>'+field('owner',t('主人稱呼','Owner name'),info.owner,'text','maxlength=80')+field('phone',t('電話','Phone'),info.phone,'tel','maxlength=40')+submit(t('確認並激活','Confirm activation'))+'</form>';
 if(screen==='existing')h+='<h1>'+state(info.status)+'</h1>'+card(info.review)+button('withdraw',t('撤回評價及照片','Withdraw review and photo'));
 if(screen==='write'){
 const r=info.review||{};
 h+='<h1>'+t('分享使用體驗','Share your experience')+'</h1><form>'+field('name',t('毛孩名字','Pet name'),r.name||customer.pet,'text','maxlength=80')+field('breed',t('品種','Breed'),r.breed||info.breed,'text','maxlength=100')+t('整體評分','Overall rating')+'<div class="stars row">'+[1,2,3,4,5].map(n=>'<label><input type=radio name=rating required aria-label="'+n+'" value="'+n+'" '+(rating===n?'checked':'')+'><span class="'+(rating>=n?'on':'')+'">★</span></label>').join('')+'</div><label>'+t('用起來感覺如何？','How has the tag worked for you?')+'<textarea id=words rows=4 maxlength=600 required>'+esc(r.words)+'</textarea></label>'+picker()+'<small>'+t('請避免展示電話、地址或可掃描的二維碼。','Keep phone numbers, addresses and QR codes out of the photo and text.')+'</small><label class=row><input type=checkbox id=consent required>'+t('我確認這是我的真實體驗，同意官網展示以上毛孩名字、品種、評分、文字及所選照片。','This is my own experience. I agree to display the pet name, breed, rating, comments and selected photo on the website.')+'</label>'+submit(t('提交評價','Submit review'))+'</form>'
 }
 if(screen==='orders'){
 h='<h1>'+t('客戶邀請及評價','Invitations & reviews')+'</h1><p>'+t('選擇已售出的名牌','Select a sold tag')+'</p>'+orders.map((o,i)=>button('order-'+i,esc(o.pet)+' · '+esc(o.oid)+'<br><small>'+[o.offline?t('線下','Offline'):t('其他訂單','Other order'),o.active?t('已激活','Activated'):o.invited?t('已邀請','Invited'):'',state(o.status)].filter(Boolean).join(' · ')+'</small>')).join('')+ '<a href="/family.html?lang='+lang()+'">'+t('查看公開評價','View public reviews')+'</a>'
 }
 if(screen==='detail'){
 h=back+'<h1>'+esc(item.pet)+'</h1><p>'+esc(item.oid)+' · '+(info.active?t('已激活','Activated'):t('未激活','Not activated'))+'</p>';
 if(info.review)h+='<h3>'+state(info.status)+'</h3>'+card(info.review)+(info.status==='pending'?button('approve',t('批准公開','Publish'),true)+button('reject',t('退回修改','Return for changes')):info.status==='published'?button('hide',t('撤下評價','Unpublish')):'');
 h+='<form>'+field('email',t('客戶電郵','Customer email'),info.email,'email',info.editable?'maxlength=254':'readonly')+'<small>'+t('請核實買家身分及電郵。激活後，這個電郵可登入及管理訂單。','Verify the buyer and their email. After activation this address can manage the order.')+'</small>'+picker()+submit(t('生成專屬邀請連結','Create invitation'))+'</form><small>'+t('14 天內有效。重新生成會令舊連結失效。','Valid for 14 days. A new link replaces the previous one.')+'</small>';
 if(link)h+='<textarea readonly id=share rows=4>'+esc(link)+'</textarea>'+button('copy',t('複製連結','Copy link'),true)+'<a href="https://wa.me/?text='+encodeURIComponent(t('這是 '+item.pet+' 的 8TSUN8 專屬邀請，可激活名牌或分享使用體驗。','Here is your 8TSUN8 invitation for '+item.pet+'. Activate the tag or share your experience.')+'\n'+link)+'" rel="noopener noreferrer">'+t('用 WhatsApp 分享','Share via WhatsApp')+'</a>';
 if(link||Date.parse(info.expires)>Date.now())h+=button('revoke',t('撤銷邀請連結','Revoke link'))
 }
 if(screen==='gallery')h='<small>8TSUN8 FAMILY</small><h1>'+t('戴上 8TSUN8 的毛孩們','Meet the 8TSUN8 family')+'</h1>'+(items.length?items.map(card).join(''):'<p>'+t('暫時未有公開評價。','No published reviews yet.')+'</p>')+(more?button('more',t('載入更多','Load more')):'');
 root.innerHTML=h
}

async function ordersPage(){orders=(await api('orders')).items;show('orders')}
async function detail(){link='';info=await api('detail',{slug:item.slug});pic=info.draft||'';show('detail')}
async function gallery(){const r=await api('gallery',{offset:items.length});items.push(...r.items);more=r.items.length===4;screen='gallery';render()}
async function start(){customer=await api('start');show('welcome')}
async function activate(){const out=await api('activate',{owner:val('owner'),phone:val('phone'),version:info.version});location.assign('/owner.html?view=profile&lang='+lang()+'&order='+encodeURIComponent(out.id)+'&tag='+encodeURIComponent(out.slug))}
async function enter(){
 if(!customer.valid)return show('email');
 if(intent==='activate'){
  info=await api('profile');if(info.active)return activate();show('profile')
 }else{
  info=await api('review');pic=info.review?.pic||info.draft||'';rating=info.review?.rating||0;show(info.review&&info.status!=='returned'?'existing':'write')
 }
}
async function requestCode(){email=val('email');await api('request',{email});show('code')}
document.addEventListener('submit',e=>{
 e.preventDefault();run(async()=>{
 if(screen==='detail'){
  if(!confirm(t('確認這是 '+item.pet+' 主人的電郵？\n','Confirm the owner’s email for '+item.pet+'?\n')+val('email')))return;
  const r=await api('invite',{slug:item.slug,email:val('email'),pic});
  link=location.origin+'/invite.html?lang='+lang()+'#'+r.token;
  info.email=val('email');render();$('#share').scrollIntoView({block:'center'})
 }else if(screen==='email')await requestCode();
 else if(screen==='code'){await api('verify',{email,code:val('code')});customer.valid=true;await enter()}
 else if(screen==='profile')await activate();
 else if(screen==='write'){await api('submit',{revision:info.revision,name:val('name'),breed:val('breed'),rating,words:val('words'),pic,consent:$('#consent').checked});await enter()}
 })
});
function setPic(v){pic=v;$('#photo').innerHTML=photo(v);$('#remove').hidden=!v;if($('#consent'))$('#consent').checked=false}
document.addEventListener('change',e=>{
 if(e.target.name==='rating'){rating=Number(e.target.value);document.querySelectorAll('.stars span').forEach((el,i)=>el.classList.toggle('on',i<rating))}
 if(e.target.id==='file'&&e.target.files.length)run(async()=>{
 const u=URL.createObjectURL(e.target.files[0]);
 try{
 const img=new Image();img.src=u;await img.decode();
 const c=document.createElement('canvas'),scale=Math.min(1,900/Math.max(img.width,img.height));c.width=img.width*scale;c.height=img.height*scale;
 c.getContext('2d').drawImage(img,0,0,c.width,c.height);const jpg=c.toDataURL('image/jpeg',.78);if(jpg.length>800000)throw Error();setPic(jpg)
 }catch{setPic('');throw Error('photo')}finally{URL.revokeObjectURL(u);e.target.value=''}
 })
});
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 const a=b.dataset.act;
 if(b.id==='lang'&&!busy){
 const data=[...root.querySelectorAll('input[id]:not([type=file]),textarea[id]')].map(f=>[f.id,f.value,f.checked]);
 en=!en;if(link)link=link.replace(/lang=[^#]+/,'lang='+lang());render();
 for(const [k,v,on] of data){if(k!=='share'&&$('#'+k)){$('#'+k).value=v;$('#'+k).checked=on}}
 return
 }
 if(!a)return;
 run(async()=>{
 if(a==='reload')return location.reload();
 if(a==='more')return gallery();
 if(a==='back')return view==='merchant'?ordersPage():start();
 if(a.startsWith('order-')){item=orders[+a.slice(6)];return detail()}
 if(a==='activate'||a==='review'){intent=a;return enter()}
 if(a==='resend')return requestCode();
 if(a==='remove')return setPic('');
 if(a==='copy'){try{await navigator.clipboard.writeText(link);b.textContent=t('已複製','Copied')}catch{$('#share').select()}return}
 if(a==='withdraw'){if(confirm(t('撤回評價及照片？','Withdraw review and photo?'))){await api(a,{revision:info.revision});await start()}return}
 if(['approve','hide','revoke','reject'].includes(a)&&confirm(b.textContent+'?')){await api(a,{slug:item.slug,revision:info.revision});await detail()}
 })
});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
window.addEventListener('hashchange',()=>location.reload());
run(view==='gallery'?gallery:view==='merchant'?ordersPage:start);
})();