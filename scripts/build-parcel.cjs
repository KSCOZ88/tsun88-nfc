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

// Calculate the quote from the same catalogue used to validate payments.
{
 const page=read('dist/index.html');
 const {tagCents,destinations}=JSON.parse(read('server/shipping-rates.json'));
 const priority='HK CN MO TW US CA GB DE FR JP KR SG MY AU'.split(' ');
 const catalog=Object.entries(destinations).map(([key,{zh,en,cents}])=>{
  if(!Number.isSafeInteger(cents)||cents<0||!zh||!en)throw Error('Missing delivery rate '+key);
  return [key,zh,en,cents];
 });
 const css=`<style>
 #contentsDialog .shipQuote{margin:14px 0 4px;padding:13px 14px;background:#edf7f5;border-radius:16px;color:#214b49;font-size:14px;line-height:1.42;letter-spacing:0}
 #contentsDialog .shipQuote label{display:flex;align-items:center;gap:12px;font-size:14px;font-weight:650;white-space:nowrap}
 #contentsDialog .shipQuote select{box-sizing:border-box;min-width:0;flex:1;width:0;max-width:100%;font:inherit;font-size:16px;color:#194c48;background:white;border:1px solid #c9dfda;border-radius:11px;height:42px;padding:0 8px;text-overflow:ellipsis;cursor:pointer}
 #contentsDialog .shipQuote select:focus-visible{outline:2px solid #247c71}
 #contentsDialog .shipQuote .sqAmounts{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:11px 0;padding-bottom:10px;border-bottom:1px solid #d0e5e0}
 #contentsDialog .shipQuote .sqAmounts div+div{border-left:1px solid #c9dfda;padding-left:14px}
 #contentsDialog .shipQuote span{font-size:13px;color:#456763;display:block}
 #contentsDialog .shipQuote strong{display:block;font-size:19px;font-weight:750;line-height:1.35;color:#155f55}
 #contentsDialog .shipQuote b{display:block;font-size:14px;margin-bottom:3px}
 #contentsDialog .shipQuote a{color:#145d53;text-decoration:underline;text-underline-offset:3px}
 #contentsDialog .shipQuote [hidden]{display:none!important}
 #contentsDialog .tagClose{z-index:2}
 @media(max-width:380px){#contentsDialog{padding-inline:16px}#contentsDialog .shipQuote{padding:12px}}
 </style>`;
 const markup=`<section class="shipQuote" id="shipQuote" translate="no">
 <label><span id="sqTo"></span><select id="sqCountry"></select></label>
 <div aria-live="polite" aria-atomic="true">
 <div class="sqAmounts"><div><span id="sqFee"></span><strong id="sqCost"></strong></div><div><span id="sqTotal"></span><strong id="sqPrice"></strong></div></div>
 <b id="sqEta"></b><span id="sqNote"></span>
 <a id="sqAsk" href="https://wa.me/85295114233" target="_blank" rel="noopener" hidden></a>
 </div></section>`;
 function quote(catalog,priority,tagCents){
  const by=id=>document.getElementById(id);
  const select=by('sqCountry');
  const zh=document.documentElement.lang.startsWith('zh');
  const t=(z,e)=>zh?z:e;
  const money=c=>'HK$'+(c/100).toLocaleString('en-HK',{maximumFractionDigits:2});
  if(select.lang!==document.documentElement.lang||!select.options.length){
   const current=select.value||'HK',field=zh?1:2;
   const rank=k=>priority.includes(k)?priority.indexOf(k):priority.length;
   catalog.sort((a,b)=>rank(a[0])-rank(b[0])||a[field].localeCompare(b[field],zh?'zh-HK':'en'));
   select.replaceChildren(...catalog.map(row=>new Option(row[field],row[0])));
   select.value=current;
   select.lang=document.documentElement.lang;
  }
  by('sqTo').textContent=t('配送至','Ship to');
  by('sqFee').textContent=t('標準運費','Shipping');
  by('sqTotal').textContent=t('連運費合計','Total incl. shipping');
  select.onchange=()=>{
   const key=select.value,entry=catalog.find(x=>x[0]===key);
   const hk=key==='HK',target=priority.includes(key);
   by('sqCost').textContent=entry[3]?money(entry[3]):t('免費','Free');
   by('sqPrice').textContent=money(tagCents+entry[3]);
   by('sqEta').textContent=hk?t('預計約一星期內送達','Estimated arrival in about a week'):
    target?t('寄出後目標 5–7 個工作天送達','Delivery target: 5–7 business days after dispatch'):
    t('送達時間需按地址確認','Delivery time depends on your address');
   by('sqNote').textContent=hk?t('付款及資料確認後製作 1–3 天，配送 1–3 天。','After confirmation, allow 1–3 days to make your tag and 1–3 days for delivery.'):
    target?t('另需製作 1–3 天。實際時效視配送地區而定。','Add 1–3 days for production. Transit times vary by location.'):
    t('製作約需 1–3 天。下單前可查詢配送時間。','Production takes 1–3 days. Check transit time before ordering.');
   const ask=by('sqAsk');
   ask.hidden=target;
   if(!target){
    ask.textContent=t('WhatsApp 查詢時效','Ask on WhatsApp');
    ask.href='https://wa.me/85295114233?text='+encodeURIComponent(t('你好，請問狗牌送到'+entry[1]+'大約要多久？','Hi, how long would delivery to '+entry[2]+' take?'));
   }
  };
  select.onchange();
 }
 const anchor='<h2 id="contentsTitle"></h2>',open='details.showModal();';
 if(page.split(anchor).length!==2||page.split(open).length!==2)throw Error('Inclusions markup changed');
 const args=JSON.stringify([catalog,priority,tagCents]).replaceAll('<','\\u003c');
 write('index.html',page.replace('</head>',css+'</head>').replace(anchor,anchor+markup)
  .replace(open,()=>`(${quote})(...${args});details.showModal();details.scrollTop=0;`));
}

// The fitting examples are a visual guide only. Preserve the dimensioned Lucky drawing.
{
 const page=read('dist/index.html');
 const css=`<style>
 .fitGuide{max-width:360px;margin:18px auto 20px;scroll-margin-top:88px;letter-spacing:0;color:#203f4d}
 .fitGuide .fitTop{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;font-size:16px}
 .fitGuide .fitTop small{font-size:13px;font-weight:550;color:#446563}
 .fitGuide .fitButtons{padding:4px;display:flex;border-radius:24px;background:#e1edeb;margin:12px 0}
 .fitGuide .fitButtons button{display:block;min-width:0;flex:1;border:0;color:#355657;background:none;border-radius:21px;min-height:40px;font:600 14px/1.3 system-ui;padding:5px 2px;cursor:pointer;box-shadow:none;letter-spacing:0}
 .fitGuide .fitButtons button[aria-pressed=true]{background:#225e56;color:white}
 .fitGuide .fitRail{display:flex;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;scrollbar-width:none;gap:10px;border-radius:18px}
 .fitGuide .fitRail::-webkit-scrollbar{display:none}
 .fitGuide .fitCard{flex:0 0 min(69%,222px,29svh);overflow:hidden;scroll-snap-align:center;scroll-snap-stop:always;border-radius:17px;position:relative;background:#fff}
 .fitGuide .fitCard:first-child{margin-left:calc((100% - min(69%,222px,29svh))/2)}
 .fitGuide .fitCard:last-child{margin-right:calc((100% - min(69%,222px,29svh))/2)}
 .fitGuide .fitScene{position:relative;overflow:hidden;aspect-ratio:506/1024}
 .fitGuide .fitScene img{display:block;position:absolute;max-width:none;top:0;left:0;margin:0;padding:0;height:auto;border-radius:0;pointer-events:none}
 .fitGuide .fitScene .fitDogs{width:303.5574%;transform:translateX(var(--offset))}
 .fitGuide .fitScene .fitTag{filter:drop-shadow(1px 3px 2px #41261855);transform:translate(-50%,-8.5%)}
 .fitGuide .fitCaption{position:absolute;bottom:9px;left:50%;transform:translateX(-50%);background:#fffffff2;padding:6px 10px;border-radius:16px;text-align:center;font:600 12px/1.4 system-ui;white-space:nowrap;color:#203f4d}
 .fitGuide .fitFoot{font:400 12px/1.5 system-ui;color:#526c74;text-align:center;display:block;margin:10px 0}
 @media(max-height:540px){.fitGuide .fitCard{flex-basis:155px}.fitGuide .fitCard:first-child{margin-left:calc(50% - 77.5px)}.fitGuide .fitCard:last-child{margin-right:calc(50% - 77.5px)}}
 </style>`;
 function initFit(direct){
  const breeds=[
   ['小型犬','Small','貴賓犬','Poodle',4,266,738,116],
   ['中型犬','Medium','唐狗','Mixed breed',15,771,748,124],
   ['大型犬','Large','金毛尋回犬','Golden Retriever',30,1299,755,99]
  ];
  const t=(a,b)=>document.documentElement.lang.startsWith('zh')?a:b;
  const guides=[];
  for(const box of document.querySelectorAll('.lucky-faq-size')){
   const host=document.createElement('div');host.className='fitGuide';host.translate=false;
   host.innerHTML='<div class="fitTop"><b></b><small></small></div><div class="fitButtons" role="group"></div><div class="fitRail"></div><span class="fitFoot"></span>';
   const buttons=host.querySelector('.fitButtons'),rail=host.querySelector('.fitRail');
   let active=0;
   function mark(i){
    active=i;
    Array.from(buttons.children).forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)));
   }
   function go(i,smooth){
    const card=rail.children[i];
    const left=card.getBoundingClientRect().left-rail.getBoundingClientRect().left+rail.scrollLeft+(card.offsetWidth-rail.clientWidth)/2;
    rail.scrollTo({left,behavior:smooth&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant'});
    mark(i);
   }
   breeds.forEach(([z,e,bz,be,kg,x,y,h],i)=>{
    const b=document.createElement('button');b.type='button';b.onclick=()=>go(i,true);buttons.append(b);
    const card=document.createElement('div');card.className='fitCard';
    card.innerHTML='<div class="fitScene"><img class="fitDogs" loading="lazy" alt="" src="/assets/fit-dogs.webp"><img loading="lazy" class="fitTag" alt="" src="/assets/lucky-custom-pet-tag-front.webp"></div><span class="fitCaption"></span>';
    const scene=card.firstChild,tag=scene.lastChild;
    scene.style.setProperty('--offset',-(i*512+3)/1536*100+'%');
    tag.style.left=(x-i*512-3)/506*100+'%';tag.style.top=y/1024*100+'%';tag.style.width=h*.875/506*100+'%';
    rail.append(card);
   });
   function localize(){
    const title=t('佩戴效果參考','Compare the fit');
    host.querySelector('b').textContent=title;buttons.setAttribute('aria-label',title);
    host.querySelector('small').textContent=t('狗牌約 10 克','Tag weight ≈ 10 g');
    host.querySelector('.fitFoot').textContent=t('左右滑動比較體型 · 模擬佩戴，僅供參考','Swipe to compare. Simulated fit for illustration only.');
    breeds.forEach(([z,e,bz,be,kg],i)=>{
     buttons.children[i].textContent=t(z,e);
     rail.children[i].lastChild.textContent=t(bz,be)+' · '+t('約 ','~')+kg+' kg';
    });
   }
   localize();mark(0);
   new MutationObserver(localize).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
   rail.onscroll=()=>{if(rail.clientWidth)mark(Math.max(0,Math.min(2,Math.round(rail.scrollLeft/(rail.children[0].offsetWidth+10)))))};
   box.append(host);
   if(window.ResizeObserver)new ResizeObserver(()=>{if(rail.clientWidth)go(active,false)}).observe(rail);
   guides.push(host);
  }
  if(direct){
   const focus=()=>{
    const first=guides.find(el=>el.closest('footer')?.getClientRects().length)||guides[0];
    if(!first)return;
    for(let p=first.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
    requestAnimationFrame(()=>first.scrollIntoView({block:'center',behavior:'instant'}));
   };
   window.addEventListener('load',focus,{once:true});
  }
 }
 const direct=process.env.VERCEL_ENV==='preview'?"(typeof tsunHomeEntry==='undefined'?new URL(location.href):tsunHomeEntry).searchParams.get('fit')==='1'":"false";
 const pos=page.lastIndexOf('</body>');
 if(pos<0||!page.includes('lucky-faq-size'))throw Error('Size FAQ missing');
 write('index.html',page.slice(0,pos).replace('</head>',css+'</head>')+'<script>('+initFit+')('+direct+');</script>'+page.slice(pos));
}

// The complete sandbox and all shortcuts are excluded from production builds.
if(process.env.VERCEL_ENV==='preview'){
 const theme=read('dist/owner.html').match(/<style>([\s\S]*?)<\/style>/)[1];
 const care=read('scripts/care-preview.html').replace('/*OWNER*/',()=>theme);
 write('care-preview.html',care);
 write('care-desk.html',care);
 const page=read('dist/index.html');
 const link=`<script>
 (()=>{
 const panel=document.getElementById('tsOwnerPanel');
 const order=panel.querySelector('[data-owner-view="order"]');
 const a=order.cloneNode(true);a.removeAttribute('data-owner-view');
 a.querySelector('.ts-start-zh').textContent='8TSUN8 Care · 售後服務';
 a.querySelector('.ts-start-en').textContent='8TSUN8 Care';
 a.querySelector('svg').innerHTML='<path d="M12 21 3.5 12.6C-2 6.5 6 0 12 6.5 18 0 26 6.5 20.5 12.6Z"/><path d="M8.5 12h7M12 8.5v7"/>';
 function sync(){a.href='/care-preview.html?lang='+(document.documentElement.lang.startsWith('zh')?'zh-Hant':'en')}
 sync();new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});order.after(a);
 })();
 </script>`;
 const pos=page.lastIndexOf('</body>');
 write('index.html',page.slice(0,pos)+link+page.slice(pos));
 const portal=read('dist/merchant-portal.html');
 write('merchant-portal.html',portal.replace('<a id="familyDesk"', '<a href="/care-desk.html" id="careDesk">8TSUN8 Care</a><a id="familyDesk"'));
 const ownerJs=read('dist/owner.js');
 write('owner.js',ownerJs.replace('if(tab===1)return progress(order);',`if(tab===1){
 progress(order);
 if(!admin)ui.insertAdjacentHTML('beforeend','<a class="button full" href="/care-preview.html?lang='+locale()+'">'+t('8TSUN8 Care · 售後服務（示例）','8TSUN8 Care · Demo')+'</a>');
 return;
 }`));
}
