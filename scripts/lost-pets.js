'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const trial=document.documentElement.hasAttribute('data-trial');
 const params=new URLSearchParams(location.search);
 const en=params.get('lang')==='en',lang=en?'en':'zh-Hant';
 const t=(zh,english)=>en?english:zh;
 const districts=new Map(window.LostDistricts.map(([code,zh,eng])=>[code,{label:t(zh,eng),all:zh+' '+eng}]));
 const area=el('district'),query=el('search'),results=el('results'),count=el('count');
 const heading=t('尋找走失毛孩','Lost Pets');
 document.documentElement.lang=lang;
 document.title=heading+' · 8TSUN8';
 el('heading').textContent=heading;
 if(trial){
  el('demo').hidden=false;
  el('demo').textContent=t('預覽 · 模擬資料','Preview · Sample data');
 }
 el('lead').textContent=t('見過牠嗎？點選尋寵啟事，告訴主人你在哪裡見過牠。','Recognise a pet? Tap the listing to tell the owner where you saw them.');
 el('language').textContent=t('EN','中文');
 el('language').lang=t('en','zh-Hant');
 el('home').href=el('back').href='/?lang='+lang;
 el('home').setAttribute('aria-label',t('8TSUN8 首頁','8TSUN8 home'));
 el('back').textContent=t('返回首頁','Back to home');
 el('manage').href=trial?'/owner-sample.html?lang='+lang+'#rescue':'/owner.html?lang='+lang+'&view=profile';
 el('manage').textContent=t('主人專區 · 管理走失模式 →','Owner · Manage Lost Mode →');
 el('reset').textContent=t('清除篩選','Clear filters');
 el('retry').textContent=t('重新載入','Retry');
 area.setAttribute('aria-label',t('按地區篩選','Filter by country or region'));
 area.add(new Option(t('所有地區','All regions'),''));
 function regions(pets){
  const selected=area.value;
  const active=new Set(pets.map(p=>p.district).filter(id=>districts.has(id)).map(id=>id.startsWith('geo-')||id==='other'?id:'geo-HK'));
  area.length=1;
  if(selected)active.add(selected);
  for(const [code,{label}] of districts)if(active.has(code))area.add(new Option(label,code));
  area.value=selected;
 }
 const initial=params.get('district');
 if(districts.has(initial)){
  const country=initial.startsWith('geo-')||initial==='other'?initial:'geo-HK';
  area.add(new Option(districts.get(country).label,country,true,true));
  if(country!==initial)query.value=districts.get(initial).label.split(' · ').pop();
 }
 query.placeholder=t('名字、犬種或地點','Name, breed or place');
 query.setAttribute('aria-label',query.placeholder);
 query.value=history.state?.lostQuery??query.value;
 let pets=null,failed=false,pending=false;
 const normal=s=>String(s).normalize('NFKC').toLowerCase().replace(/\s+/g,'');
 const breed=p=>trial&&['唐狗','Mixed breed'].includes(p.breed)?t('唐狗','Mixed breed'):p.breed;
 function makeCard(p){
  const card=el('entry').content.firstElementChild.cloneNode(true);
  card.href='/trail.html?'+new URLSearchParams({id:p.id,lang,from:'directory'});
  const img=card.querySelector('img');
  const fallback=()=>{
   img.onerror=null;
   if(trial){img.className='sample';img.src='/owner-face.webp';return}
   const placeholder=document.createElement('span');
   placeholder.className='no-photo';
   placeholder.append(el('home').querySelector('svg').cloneNode(true),t('暫無照片','No photo'));
   img.replaceWith(placeholder);
  };
  if(p.photo?.startsWith('data:image/jpeg;base64,')){img.onerror=fallback;img.src=p.photo}else fallback();
  card.querySelector('h3').textContent=p.name;
  card.querySelector('.breed').textContent=breed(p)||'';
  card.querySelector('.where span').textContent=[districts.get(p.district)?.label,p.area].filter(Boolean).join(' · ')||t('地區未提供','Region not given');
  const time=card.querySelector('time');
  if(p.seen){
   time.dateTime=p.seen;
   const [date,hm]=p.seen.split('T');
   const [y,m,d]=date.split('-');
   time.textContent=t(y+'年'+Number(m)+'月'+Number(d)+'日',d+'/'+m+'/'+y)+' · '+hm;
  }else time.hidden=true;
  card.querySelector('strong').textContent=t('查看詳情及提供線索 →','View & report →');
  return card;
 }
 function render(){
  const term=normal(query.value);
  const filter=area.value;
  el('language').href='?lang='+t('en','zh-Hant')+(filter?'&district='+encodeURIComponent(filter):'');
  el('reset').hidden=!term&&!filter;
  const matches=(pets||[]).filter(p=>(!filter||p.district===filter||(filter==="geo-HK"&&districts.has(p.district)&&p.district!=="other"&&!p.district.startsWith("geo-")))&&(!term||
    [p.name,p.breed,breed(p),p.area,districts.get(p.district)?.all].some(s=>s&&normal(s).includes(term))));
  const n=matches.length;
  const label=failed?t('暫時無法載入','Unable to load'):pets===null?t('正在載入…','Loading…'):t(n+' 隻毛孩等待回家',n===1?'1 lost pet':n+' lost pets');
  if(count.textContent!==label)count.textContent=label;
  el('empty').hidden=!!n||(!failed&&pets===null);
  el('retry').hidden=!failed;
  el('message').textContent=failed?t('請檢查網絡連線，再試一次。','Check your connection and try again.'):pets?.length?
    t('找不到符合條件的毛孩。請試試其他地區或關鍵字。','No matches. Try another region or search term.'):
    t('目前沒有公開的尋寵啟事。','No public lost pet notices at the moment.');
  results.replaceChildren(...matches.map(makeCard));
 }
 function change(){
  const url=new URL(location.href);
  if(area.value)url.searchParams.set('district',area.value);else url.searchParams.delete('district');
  history.replaceState({...history.state,lostQuery:query.value},'',url);
  render();
 }
 el('reset').onclick=()=>{area.value='';query.value='';change();area.focus()};
 area.onchange=query.oninput=change;
 let timer;
 async function refresh(){
  if(document.hidden){clearTimeout(timer);return}
  if(pending)return;
  clearTimeout(timer);
  pending=true;
  const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),30000);
  let page=0;
  try{
   const unique=new Map();
   for(;;){
    const r=await fetch('/api/order-email?trail=1',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'directory',page}),cache:'no-store',signal:ctrl.signal});
    if(!r.ok)throw Error();
    const batch=await r.json();
    if(!Array.isArray(batch.pets))throw Error();
    for(const p of batch.pets)unique.set(p.id,p);
    if(batch.more!==true)break;
    if(!batch.pets.length||++page>=50)throw Error();
   }
   const next=[...unique.values()];
   if(!pets||next.length!==pets.length||next.some((p,i)=>['id','name','breed','district','area','seen','photo'].some(key=>p[key]!==pets[i][key]))){
    failed=false;pets=next;regions(next);render();
   }
  }catch{failed=true;pets=null;render()}
  finally{
   clearTimeout(timeout);pending=false;
   if(!document.hidden)timer=setTimeout(refresh,Math.min(120000,15000*(page+1)));
  }
 }
 el('retry').onclick=refresh;
 window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
 document.addEventListener('visibilitychange',refresh);
 render();refresh();
})();

