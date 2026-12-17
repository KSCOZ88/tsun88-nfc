window.rescueScan=async function(pet,slug){
  const demo=location.pathname==='/owner-result.html';
  const banner=document.querySelector('.lost-banner'),hero=document.querySelector('header.hero');
  if(!banner||!hero||(!demo&&!slug))return;
  const title=banner.querySelector('.lb-title'),sub=banner.querySelector('.lb-sub');
  const card=banner.closest('.card'),en=pet.profile_language==='en';
  const neutralTitle=title.textContent,neutralHelp=sub.textContent;
  let alertPanel,seq=0;
  async function refresh(){
    const request=++seq;
    // A restored page must not keep a previous missing alert after the pet is found.
    if(alertPanel){
      placeholder.replaceWith(card);alertPanel.remove();alertPanel=null;
      banner.classList.remove('is-missing');
      title.textContent=neutralTitle;sub.textContent=neutralHelp;
      title.removeAttribute('style');sub.removeAttribute('style');
    }
    let report;
    try{
      if(demo){
        report=JSON.parse(localStorage.getItem('rescue.lucky')||'null') ||
          {active:new URLSearchParams(location.search).get('lost')==='1'};
      }else{
        const res=await fetch('/api/order-email?hub=1',{method:'POST',cache:'no-store',
          headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'missingPublic',slug})});
        if(!res.ok)return;
        report=await res.json();
      }
    }catch{return}
    if(request!==seq||report?.active!==true)return;
    card.before(placeholder);
    banner.classList.add('is-missing');
    const panel=alertPanel=document.createElement('div');
    panel.style.cssText='max-width:600px;margin:auto;padding:12px;box-sizing:border-box;overflow-wrap:anywhere';
    hero.before(panel);panel.append(card);
    title.style.cssText='font-size:22px;line-height:1.3';
    title.textContent=en?pet.pet_name+' is missing':pet.pet_name+' 走失了';
    sub.style.cssText='white-space:pre-line;font-size:15px;color:#773533;margin:8px 0;line-height:1.5';
    sub.textContent=[report.area,report.seen?.replace('T',' '),report.note ||
      (en?'Please help me get home.':'請幫我回家。'),demo?(en?'Demo only':'僅供示範'):''].filter(Boolean).join('\n');
    if(!demo||location.pathname==='/owner-result.html'){
     const instance=demo?JSON.parse(localStorage.getItem('tsun.trail.v1')||'null'):report;
     if(instance?.id){
      const a=document.createElement('a');a.href='/trail.html?id='+encodeURIComponent(instance.id)+'&lang='+(en?'en':'zh-Hant');
      a.style.cssText='display:block;text-align:center;padding:14px;background:#24645c;color:white;font-weight:bold;border-radius:22px;margin:10px auto';
      a.textContent=en?'Report a sighting or contact the owner':'提供線索或聯絡主人';panel.append(a);
     }
    }
  }
  const placeholder=document.createComment('contact card');
  window.addEventListener('pageshow',event=>{if(event.persisted)refresh()});
  if(demo)window.addEventListener('storage',event=>{if(event.key==='rescue.lucky')refresh()});
  await refresh();
};
