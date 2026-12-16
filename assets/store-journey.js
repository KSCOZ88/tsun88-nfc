/* No tracking on merchant tools, public pet profiles, or payment returns. */
(()=>{
 'use strict';
 if(!['/','/index','/index.html','/custom-pet-tags','/zh-hant/custom-pet-tags','/custom-pet-tags.html','/zh-hant/custom-pet-tags.html'].includes(location.pathname)||
    navigator.globalPrivacyControl||navigator.doNotTrack==='1'||!window.crypto?.randomUUID||
    /bot|crawler|spider|headless|preview/i.test(navigator.userAgent))return;
 const entry=typeof tsunHomeEntry==='undefined'?new URL(location.href):tsunHomeEntry;
 if(['stripe','paypal','airwallex','token','session_id','payment','order','PayerID'].some(k=>entry.searchParams.has(k)))return;
 const key='8tsun8.visit',now=Date.now();
 function channel(){
  const utm=(entry.searchParams.get('utm_source')||'').toLowerCase();
  let host='';
  try{host=new URL(document.referrer).hostname;}catch{}
  for(const [source,re] of Object.entries({
   instagram:/^(ig|instagram)$/i,facebook:/^(fb|facebook)$/i,google:/^google$/,whatsapp:/^(whatsapp|wa)$/,wechat:/^(wechat|weixin)$/,tiktok:/^tiktok$/
  }))if(re.test(utm))return source;
  if(utm)return 'other';
  if(!host||/(^|\.)8tsun8\.com$/.test(host))return 'direct';
  if(/(^|\.)google\.[a-z.]+$/.test(host))return 'google';
  for(const k of ['instagram','facebook','whatsapp','tiktok'])if(host===k+'.com'||host.endsWith('.'+k+'.com'))return k;
  return 'other';
 }
 let visit;
 try{visit=JSON.parse(sessionStorage.getItem(key));}catch{}
 if(!visit||now-visit.last>1800000||!visit.id)visit={id:crypto.randomUUID(),source:channel(),stage:0};
 const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
 function send(stage,order=''){
  if(!stage||stage<visit.stage||stage===visit.stage&&order===visit.order)return;
  visit.stage=stage;visit.last=Date.now();visit.order=order;
  try{sessionStorage.setItem(key,JSON.stringify(visit));}catch{}
  const body=JSON.stringify({id:visit.id,source:visit.source,stage,order});
  fetch('/api/order-email?journey=1',{method:'POST',headers:{'Content-Type':'application/json'},
    referrerPolicy:'no-referrer',credentials:'omit',keepalive:true,body}).catch(()=>{});
 }
 const builder=document.getElementById('customize');
 function observe(){
  if(document.hidden||document.prerendering)return;
  if(!builder){send(1);return;}
  if(typeof nfcEditingPaidOrder!=='undefined'&&nfcEditingPaidOrder)return;
  const page=document.querySelector('.page.active')?.id;
  if(page==='checkout'){
   const id=typeof currentOrder!=='undefined'&&currentOrder?.id;
   if(!id||currentOrder.paymentStatus==='paid')return;
   crypto.subtle.digest('SHA-256',new TextEncoder().encode(id)).then(x=>send(8,hex(x))).catch(()=>send(8));
   return;
  }
  if(page==='customize')send(({name:2,face:3,base:4,'decor-back':5})[builder.dataset.step]||2);
  else if(page==='confirm')send(6);
  else if(page==='petProfile')send(7);
  else if(page==='home'||document.getElementById('tsunEnterGate')?.hidden===false)send(1);
 }
 if(builder){
  const mo=new MutationObserver(observe);
  document.querySelectorAll('.page,#tsunEnterGate').forEach(node=>mo.observe(node,{attributes:true,attributeFilter:['class','data-step','hidden']}));
 }
 document.addEventListener('visibilitychange',observe);
 window.addEventListener('pageshow',observe);
 observe();
})();
