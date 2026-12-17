const fs=require('fs');
const read=p=>fs.readFileSync(p,'utf8'),write=(p,v)=>fs.writeFileSync('dist/'+p,v);
write('parcel-view.js',read('server/parcel-view.js'));
const previous="<p><span class=\"ts-start-en\" lang=\"en\">The tag measures 38 × 50 mm. For a small dog, try holding a piece of paper that size against their collar or harness to see how it fits.</span><span class=\"ts-start-zh\" lang=\"zh-Hant\">狗牌尺寸為 38 × 50 毫米。小型犬也可以佩戴，建議先剪一張同樣大小的紙，放在項圈或胸背帶上比一比。</span></p>";
const answer="<div class=\"lucky-faq-size\" translate=\"no\"><p><span class=\"ts-start-en\" lang=\"en\">The tag is 38 mm wide and 50 mm tall including the key ring. For small dogs, check how much space there is on the collar or harness.</span><span class=\"ts-start-zh\" lang=\"zh-Hant\">狗牌闊 38 毫米，連鑰匙扣總高 50 毫米。小型犬也可佩戴，建議先看看項圈或胸背帶上有多少空間。</span></p><svg viewBox=\"0 0 310 270\" aria-hidden=\"true\" style=\"display:block;width:100%;max-width:320px;height:auto;margin:12px auto;background:#edf7f7;border-radius:16px\">\n <image href=\"/assets/lucky-custom-pet-tag-front.webp\" x=\"48.8\" y=\"13\" width=\"190.4\" height=\"217.6\"/>\n <g stroke=\"#54787e\" fill=\"none\" stroke-width=\"1.25\"><path d=\"M60 237v17m0-8h51m66 0h51m0-9v17M231 13.5h19m-10 0v89.25m0 38v89.25m-9 0h19\"/></g>\n <g fill=\"#234953\" font-size=\"15\" font-weight=\"600\" text-anchor=\"middle\"><text x=\"144\" y=\"251\">38 mm</text><text x=\"254\" y=\"126.75\">50 mm</text></g></svg></div>";
const home=read('dist/index.html');
if(!home.includes(previous))throw Error('Missing size FAQ');
for(const p of fs.readdirSync('dist').filter(name=>name.endsWith('.html'))){
 const html=read('dist/'+p);
 if(html.includes(previous))write(p,html.replaceAll(previous,answer));
}
const owner=read('dist/owner.html').replace('<script src="/owner.js">','<script src="/parcel-view.js"></script><script src="/owner.js">');
write('owner.html',owner);
if(process.env.VERCEL_ENV==='preview'){
 const list=home.split("details.querySelector('ul').replaceChildren(...")[1].split('.map(pair=>')[0].trim();
 const source=read('dist/owner.js');
 const demo=source.slice(0,source.indexOf('async function request(')).replace("query.get('staff')==='1'",'true')
 +source.slice(source.indexOf('async function run('),source.indexOf('function render()'))
 +'function render(){demoRender()}\n'
 +source.slice(source.indexOf('// Shared controls'),source.indexOf('window.addEventListener(\'pageshow\''))
 +read('scripts/parcel-demo.js').replace('__SIZE_FAQ__',JSON.stringify(answer)).replace('__LIST__',list);
 new Function(demo);
 write('parcel-demo.js',demo);
 write('parcel-preview.html',owner.replace('</head>','<style>html:lang(zh) .ts-start-en,html:not(:lang(zh)) .ts-start-zh{display:none}</style></head>').replace('/owner.js','/parcel-demo.js').replace('<title>8TSUN8</title>','<title>8TSUN8 · Preview</title>'));
}

// Only the storefront gets the interactive sample. No owner data or live requests.
{
 let page=read('dist/index.html');
 function swap(anchor,value){
  if(page.split(anchor).length!==2)throw Error('Home anchor: '+anchor.slice(0,48));
  page=page.replace(anchor,()=>value);
 }
 function part(file,a,b){
  const source=read('scripts/'+file),start=source.indexOf(a),end=source.indexOf(b,start);
  if(start<0||end<0)throw Error(file);
  return source.slice(start,end);
 }
 swap("let locale=explicit?requested:savedLocale()==='zh-Hant'?'zh-Hant':'en';",
  "const priorLocale=savedLocale();\n let locale=explicit?requested:['en','zh-Hant'].includes(priorLocale)?priorLocale:/^(zh|yue)([-_]|$)/i.test(navigator.languages?.[0]||navigator.language||'')?'zh-Hant':'en';");
 const start=page.indexOf("details.querySelector('ul').replaceChildren(");
 const end=page.indexOf('details.showModal()',start);
 if(start<0||end<0)throw Error('Missing price list');
 swap(page.slice(start,end),`details.querySelector('ul').replaceChildren(...[
    ['你的專屬名牌','Your personalised tag',true],
    ['專屬立體寵物頭像','Personalised 3D pet portrait'],
    ['雙色訂製名牌','Custom two-tone tag'],
    ['6 個背面配飾','6 back charms'],
    ['智能安全功能','Smart safety features',true],
    ['NFC 寵物檔案','NFC pet profile'],
    ['掃描電郵通知','Email alerts when the tag is scanned'],
    ['拾獲者可選擇分享大概位置','Optional approximate location sharing'],
    ['走失模式','Lost Mode'],
    ['專屬檔案二維碼','Personal profile QR code'],
    ['一鍵生成尋狗海報','One-tap lost dog poster'],
    ['後續服務','Ongoing support',true],
    ['免費無限次更新寵物檔案','Unlimited free pet profile updates']
   ].map(([zh,en,heading])=>{const li=document.createElement('li');li.textContent=t(zh,en);if(heading)li.className='includedHeading';return li}));
   `);
 swap("主人會收到甚麼？','What reaches you?","當有人掃描牠的名牌，你會收到電郵通知','Get notified when someone scans their tag");
 swap("有人查看了你家寵物的檔案','Someone viewed your pet’s profile","有人查看了牠的檔案','Someone opened your pet’s profile");
 swap("有人透過狗牌開啟檔案時，你就會收到電郵，即使對方沒有分享位置。','You get an email when the profile opens, even if the finder chooses not to share a location.","有人透過名牌開啟寵物檔案，你便會收到電郵通知。','You’ll get an email when someone opens your pet’s profile via the tag.");
 swap("有人分享了大概位置','A finder shared a location","有人分享了位置','Someone shared their location");
 swap("對方同意分享後，你會再收到一封電郵，內附地圖連結、時間及估計誤差。','With the finder’s permission, a second email includes a map link, time and estimated accuracy.","拾獲者同意分享大概位置後，你會再收到一封電郵，內附地圖連結、時間及估計誤差。','If the finder shares their approximate location, a second email includes a map link, time and estimated accuracy.");
 swap("<br><h2>'+bi('當有人掃描牠的名牌","<h2 class=\"ltNotify\">'+bi('當有人掃描牠的名牌");
 const swipe=page.indexOf("swipePanel.style.scrollMarginTop='76px'");
 const control=page.indexOf('pause.onclick=',swipe);
 if(swipe<0||control<0)throw Error('NFC controls');
 swap(page.slice(swipe,control),`function bindLessonSwipe(panel,hold,release,move){
 panel.style.touchAction='pan-y pinch-zoom';
 let start=null;
 panel.addEventListener('touchstart',e=>{
  if(e.touches.length!==1||e.target.closest('input,textarea,select,[contenteditable]')){start=null;release();return}
  const t=e.touches[0];start={x:t.clientX,y:t.clientY,id:t.identifier};
  hold();
 },{passive:true});
 panel.addEventListener('touchcancel',()=>{start=null;release()},{passive:true});
 panel.addEventListener('touchend',e=>{
  const s=start;start=null;
  const t=e.changedTouches[0];
  if(!s||!t||t.identifier!==s.id||e.touches.length){release();return}
  const dx=t.clientX-s.x,dy=t.clientY-s.y;
  if(Math.abs(dx)<28||Math.abs(dx)<1.35*Math.abs(dy)){release();return}
  if(e.cancelable)e.preventDefault();
  move(dx<0?1:-1);
 },{passive:false});
}
function lessonHint(panel){
 const observer=new IntersectionObserver(([e])=>{
  if(e.intersectionRatio<.43)return;
  observer.disconnect();
  panel.classList.add('lessonHint');
  setTimeout(()=>panel.classList.remove('lessonHint'),3000);
 },{threshold:[0,.43]});
 observer.observe(panel);
}
swipePanel.style.scrollMarginTop='76px';
bindLessonSwipe(swipePanel,()=>clearTimeout(timer),scheduleTour,dir=>{
 paused=true;draw((i+dir+steps.length)%steps.length);
});
lessonHint(swipePanel);
const controls=document.createElement('div');
controls.className='lessonControls';
const progress=demo.querySelector('.lt-dots');
progress.before(controls);controls.append(progress,pause);
`);
 const sample=read('scripts/home-lucky.js')
  .replace("if(location.hostname.endsWith('.vercel.app')){",process.env.VERCEL_ENV==='preview'?'if(true){':'if(false){')
  .replace('__ALERT__',()=>part('rescue-scan.js','card.before(placeholder);','\n  }'))
  .replace('__CANVAS__',()=>part('rescue.js',"qr=qrcode(0,'M')",'const blob=await'));
 new Function(sample);
 const anchor="q('.ts-journey-opening').after(demo);";
 swap(anchor,anchor+'\n'+sample+'\n');
 swap('#lt-demo{padding:48px',read('scripts/home-lucky.css')+'\n#lt-demo{padding:48px');
 {
  const directory=read('scripts/lost-home.js');
  new Function(directory);
  const pos=page.lastIndexOf('</body>');
  if(pos<0)throw Error('Missing storefront body');
  page=page.slice(0,pos)+'<script>'+directory+'</script>'+page.slice(pos);
 }
 write('index.html',page);
}
{
 const template=read('scripts/family.html');
 write('family.js',read('scripts/family.js'));
 for(const [path,view] of [['invite.html','customer'],['family.html','gallery'],['merchant-family.html','merchant']]){
  write(path,template.replace('<body>','<body data-view="'+view+'">'));
 }
 const portal=read('dist/merchant-portal.html');
 if(!portal.includes('<a id="merchantPortalSales"'))throw Error('Missing merchant menu');
 write('merchant-portal.html',portal.replace('<a id="merchantPortalSales"', '<a id="familyDesk" href="/merchant-family.html">客戶邀請及評價</a><a id="merchantPortalSales"').replace('</body>',`<script>
 (()=>{const el=document.getElementById('familyDesk');function localize(){const en=document.documentElement.lang==='en';el.href='/merchant-family.html?lang='+(en?'en':'zh-Hant');el.textContent=en?'Invitations & reviews':'客戶邀請及評價'}localize();window.addEventListener('tsun-language-change',localize)})();
 </script></body>`));
 write('owner.js',read('dist/owner.js').replace('if(id)run(()=>refresh());',"if(id)run(()=>refresh(query.get('tag')||undefined));"));
 const page=read('dist/index.html'),pos=page.lastIndexOf('</body>');
 if(pos===-1)throw Error('Missing home');
 write('index.html',page.slice(0,pos)+`<script>
 (()=>{const target=document.querySelector('.lostPetsEntry')||document.querySelector('#luckyTry')||document.querySelector('.ts-journey-opening');if(!target)return;
 const a=document.createElement('a');a.translate=false;
 a.style.cssText='display:block;width:fit-content;max-width:95%;margin:16px auto 22px;padding:12px 16px;color:#245f5b;font-size:16px;text-align:center;font-weight:650;position:relative;z-index:1';
 function sync(){const en=document.documentElement.lang.startsWith('en');a.textContent=en?'8TSUN8 Family · Customer reviews →':'8TSUN8 Family · 毛孩用家評價 →';a.href='/family.html?lang='+(en?'en':'zh-Hant')}
 sync();window.addEventListener('tsun-language-change',sync);target.after(a)})();
 </script>`+page.slice(pos));
}

// Disclose the additional first-party measurement wherever the tracking script is enabled.
if(fs.existsSync('dist/privacy.html') && read('dist/index.html').includes('/assets/store-journey.js')){
 const policy=read('dist/privacy.html');
 write('privacy.html',policy
  .replace('We measure the broad referral source', 'For tagged Instagram ads, we also use a random browser ID per ad, valid for up to 90 days in local storage, to count visitors, design starts and matched paid orders by ad code. We measure the broad referral source')
  .replace('我們在分頁暫存隨機識別碼','對附有廣告代碼的 Instagram 連結，我們亦會在本機儲存每則廣告專用的隨機瀏覽器識別碼，有效期最長 90 天，用於按廣告統計訪客、開始設計人數及已配對的付款訂單。我們在分頁暫存隨機識別碼'));
}
