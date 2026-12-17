(()=>{
const q=new URLSearchParams(location.search),$=s=>document.querySelector(s),key='8tsun.family.v1',read=()=>JSON.parse(localStorage.getItem(key)||'{}'),esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let en=q.get('lang')==='en',t=(z,e)=>en?e:z,lang=()=>en?'en':'zh-Hant',s=read(),role=q.get('role')||'merchant',step=0,code='',rating=0,pic='',busy=false;
const photo=url=>url&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(url)?'<img class="photo" style="max-width:100%;max-height:320px;border-radius:16px;object-fit:contain" src="'+url+'" alt="">':'';
function card(r){
 return '<div style="background:white;border-radius:22px;padding:18px;text-align:left;overflow-wrap:anywhere">'+photo(r.pic)+'<b>'+esc(r.name)+' · '+esc(r.breed)+'</b><div style="color:#996100">'+'★'.repeat(r.rating)+'☆'.repeat(5-r.rating)+'</div><p style="white-space:pre-wrap">'+esc(r.words)+'</p><small>'+t('已核實購買（模擬）','Verified purchase (demo)')+' · '+new Date(r.date).toLocaleDateString(lang())+'</small></div>'
}
if(!location.pathname.endsWith('family-preview.html')){
 const block=document.createElement('section');block.id='familyShowcase';block.translate=false;
 block.style.cssText='position:relative;max-width:620px;margin:32px auto;padding:24px 16px;background:#e7f4f1;border-radius:26px;text-align:center;color:#203e49;scroll-margin-top:100px';
 function sync(){
 en=document.documentElement.lang.startsWith('en');s=read();
 const target=$('.lostPetsEntry')||$('#luckyTry')||$('.ts-journey-opening');
 if(target&&!block.isConnected)target.after(block);
 block.innerHTML='<small>8TSUN8 FAMILY · '+t('預覽限定','PREVIEW')+'</small><h2 style="font-size:23px;margin:10px auto">'+t('戴上 8TSUN8 的毛孩們','Meet the 8TSUN8 family')+'</h2>'+(s.published?card(s.published):'<p>'+t('暫時未有公開評價','No published reviews yet')+'</p>')+'<a style="display:inline-block;padding:14px;color:#21635b" href="/family-preview.html?role=merchant&lang='+lang()+'">'+t('試用邀請及評價 →','Try invitations and reviews →')+'</a>';
 }
 sync();window.addEventListener('pageshow',sync);window.addEventListener('tsun-language-change',sync);new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 if(q.get('show')==='family')setTimeout(()=>{sync();block.scrollIntoView()},800);return;
}
const save=()=>localStorage.setItem(key,JSON.stringify(s)),btn=(a,title,primary=false)=>'<button type=button data-a="'+a+'" class="'+(primary?'primary':'')+'">'+title+'</button>',field=(id,title,v='',type='text',len=45)=>'<label>'+title+'<input required maxlength="'+len+'" id="'+id+'" type="'+type+'" value="'+esc(v)+'"></label>',submit=title=>'<button class=primary>'+title+'</button>',val=id=>$('#'+id).value.trim(),roles=['merchant','activate','review','family'],titles=()=>[t('商家','Merchant'),t('激活','Activate'),t('評價','Review'),t('展示','Gallery')],url=r=>location.origin+'/family-preview.html?lang='+lang()+'&role='+r;
const identity=()=>'<div class="row pet"><img class=face src="/owner-face.webp" alt="Lucky"><div><b>Lucky</b><br><small>DEMO-1216 · '+t('線下購買','Offline purchase')+'</small></div></div>';
const picker=()=>'<div id=pic>'+photo(pic)+'</div><label>'+t('選擇照片（可選）','Choose photo (optional)')+'<input type=file accept="image/*" id=file></label>'+btn('remove',t('移除照片','Remove photo'));
function render(){
 document.documentElement.lang=lang();$('#lang').textContent=t('EN','中文');$('#err').textContent='';
 $('nav').innerHTML=roles.map((r,i)=>btn(r,titles()[i],role===r?'active':'')).join('').replace('class="primary"','class="active"');
 $('aside').textContent=t('手機預覽 · 僅在此瀏覽器保存。請用測試資料，不會寄信、綁定實體名牌或公開發佈。','Preview · Stored in this browser only. Use test data. No email, actual tag changes or public posts.');
 $('footer').innerHTML=btn('reset',t('清除示範資料，重新體驗','Reset demo'));
 let h='',r=s.pending;
 if(role==='merchant'){
 h='<h1>'+t('老客戶邀請','Returning customers')+'</h1>'+identity()+'<p>'+ (s.pet?t('已激活','Activated'):t('待激活','Awaiting activation'))+'</p>';
 if(r)h+='<h3>'+t('待審核 · 已同意展示','Pending · Consent given')+'</h3>'+card(r)+btn('approve',t('在預覽中展示','Show in preview'),true)+btn('reject',t('退回修改','Return for edits'));
 if(s.published)h+=btn('hide',t('撤下已展示的評價','Unlist review'));
 h+='<p>'+t('可先代傳客戶的照片，由客戶確認後提交。','You can add a photo for the customer to confirm.')+'</p>'+picker()+btn('invite',t('生成示範邀請','Create demo invitations'),true);
 if(s.invited)h+='<h3>'+t('示範邀請已備妥','Demo invitations ready')+'</h3>'+['activate','review'].map((x,i)=>btn(x,i?t('只寫評價 →','Review only →'):t('激活名牌 →','Activate tag →'),true)+btn('copy'+x,t('複製','Copy ')+titles()[i+1]+t('示範連結',' demo link'))).join('')+'<small>'+t('連結只開啟 Lucky 示範，換裝置不會帶入照片或進度。','Links open the Lucky demo. Photos and progress stay on this device.')+'</small>';
 }else if(role==='family'){
 h='<small>8TSUN8 FAMILY</small><h1>'+t('戴上 8TSUN8 的毛孩們','Meet the 8TSUN8 family')+'</h1>'+(s.published?card(s.published):'<p>'+t('暫時未有公開評價。客戶同意及商家審核後才會展示。','No public reviews yet. Customer consent and approval are required.')+'</p>')+'<a href="/?show=family&lang='+lang()+'">'+t('查看首頁效果 →','View on homepage →')+'</a>';
 }else if(role==='activate'&&s.pet){
 h='<h1>'+t('名牌已激活','Tag activated')+'</h1>'+identity()+'<p>'+t('現可試用檔案更新、走失模式及尋狗海報。','Try profile updates, Lost Mode and missing pet posters.')+'</p><a class=primary href="/owner-sample.html?lang='+lang()+'">'+t('管理 NFC 檔案','Manage NFC profile')+'</a>'+btn('review',t('分享使用感受（可選）','Leave a review (optional)'));
 }else if(role==='review'&&(r||s.published)&&step!==2){
 h='<h1>'+(r?t('已提交，等待審核','Submitted for review'):t('已在預覽中展示','Visible in preview'))+'</h1>'+card(r||s.published)+btn('merchant',t('切換至商家審核','Switch to merchant'),true)+btn('withdraw',t('撤回評價及照片','Withdraw review and photo'));
 }else{
 const act=role==='activate';
 h='<h1>'+(act?t('激活你的名牌','Activate your tag'):t('分享使用感受','Share your experience'))+'</h1>'+identity()+'<form>';
 if(step===0)h+='<p>'+t('模擬核對購買者電郵，毋須註冊。','Simulate buyer email verification. No sign-up needed.')+'</p>'+field('email',t('電郵','Email'),'demo@example.com','email',120)+submit(t('取得示範驗證碼','Get demo code'));
 if(step===1)h+='<aside>'+t('示範驗證碼 ','Demo code ')+code+'</aside>'+field('code',t('輸入六位數字','Enter six digits'),'','tel',6)+submit(t('驗證並繼續','Verify and continue'))+btn('again',t('重新取得','New code'));
 if(step===2&&act)h+=field('name',t('毛孩名字','Pet name'),'Lucky')+field('owner',t('主人稱呼','Owner name'),'Simon')+field('phone',t('聯絡電話','Phone'),'12345678','tel',22)+'<p>'+t('示範通知電郵','Demo notification email')+' · demo@example.com</p>'+submit(t('確認並激活','Confirm activation'));
 if(step===2&&!act)h+=field('name',t('毛孩名字','Pet name'),s.pet?.pet_name||'Lucky')+field('breed',t('品種','Breed'),t('唐狗','Mixed breed'))+t('整體評分','Overall rating')+'<div class="row stars">'+[1,2,3,4,5].map(n=>'<button type=button aria-label="'+n+'" data-star="'+n+'">★</button>').join('')+'</div><label>'+t('用起來感覺如何？','How has the tag worked for you?')+'<textarea id=words rows=4 required maxlength=600></textarea></label>'+picker()+'<label class=row><input id=consent type=checkbox required>'+t('我確認這是我的真實體驗，同意官網展示以上名字、品種、評分、文字及所選照片。','This is my own experience. I agree to display the pet name, breed, rating, comments and selected photo on the website.')+'</label>'+submit(t('提交評價','Submit review'));
 h+='</form>';
 }
 $('article').innerHTML=h;
 if($('#email'))$('#email').readOnly=true;
 if($('#code'))$('#code').inputMode='numeric';
}

function go(x){
 role=roles.includes(x)?x:'merchant';step=rating=0;pic=s.image||'';render();scrollTo(0,0)
}
function error(msg){$('#err').textContent=msg;$('#err').scrollIntoView({block:'nearest'})}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b||busy)return;
 const a=b.dataset.a;
 if(b.id==='lang'){en=!en;render();rating=0;return}
 if(b.dataset.star){rating=+b.dataset.star;document.querySelectorAll('[data-star]').forEach(el=>el.classList.toggle('on',+el.dataset.star<=rating));return}
 if(!a)return;
 if(roles.includes(a))return go(a);
 if(a==='remove'){pic='';$('#pic').innerHTML='';$('#file').value='';if($('#consent'))$('#consent').checked=false;return}
 if(a.startsWith('copy')){try{await navigator.clipboard.writeText(url(a.slice(4)));b.textContent=t('已複製','Copied')}catch{b.textContent=url(a.slice(4))}return}
 if(a==='again'){code=String(Math.floor(100000+Math.random()*900000));render();return}
 if(a==='reset'){s={};sessionStorage.removeItem('owner.sample');sessionStorage.removeItem('family.pet')}
 if(a==='invite'){s.image=pic;s.invited=true}
 if(a==='approve'){s.published=s.pending;delete s.pending}
 if(a==='reject')delete s.pending;
 if(a==='hide'||a==='withdraw'){delete s.pending;delete s.published;if(a==='withdraw')delete s.image}
 save();go(a==='approve'?'family':a==='withdraw'?'review':'merchant');
 if(a==='invite')$('article h3:last-of-type')?.scrollIntoView({block:'center'})
});
document.addEventListener('change',async e=>{
 if(e.target.id!=='file'||!e.target.files.length)return;
 busy=true;
 try{
 const img=new Image(),u=URL.createObjectURL(e.target.files[0]);img.src=u;try{await img.decode()}finally{URL.revokeObjectURL(u)}
 const c=document.createElement('canvas'),scale=Math.min(1,900/Math.max(img.width,img.height));c.width=img.width*scale;c.height=img.height*scale;c.getContext('2d').drawImage(img,0,0,c.width,c.height);pic=c.toDataURL('image/jpeg',.78);$('#pic').innerHTML=photo(pic);if($('#consent'))$('#consent').checked=false;
 }catch{error(t('請選用 JPG 或 PNG','Choose a JPG or PNG'))}finally{busy=false}
});
document.addEventListener('submit',e=>{
 e.preventDefault();if(busy)return;
 if(step===0){code=String(Math.floor(100000+Math.random()*900000));step=1}
 else if(step===1){if(val('code')!==code)return error(t('驗證碼不符','Incorrect code'));step=2}
 else{
 if(!val('name'))return error(t('請填寫名字','Enter a name'));
 if(role==='activate'){
 if(!val('owner')||!/^[-+0-9 ()]{6,22}$/.test(val('phone')))return error(t('請核對聯絡資料','Check contact details'));
 s.pet={pet_name:val('name'),owner_name:val('owner'),owner_phone:val('phone')};sessionStorage.removeItem('owner.sample');sessionStorage.setItem('family.pet',JSON.stringify(s.pet));
 }else{
 if(!rating||!val('words')||!val('breed')||!$('#consent').checked)return error(t('請評分並填妥資料','Choose a rating and complete the form'));
 s.pending={name:val('name'),breed:val('breed'),words:val('words'),pic,rating,date:Date.now()};delete s.image;
 }
 save();step=0
 }
 render();scrollTo(0,0)
});
go(role)
})();