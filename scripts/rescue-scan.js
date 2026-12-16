window.rescueScan=async function(pet,slug){
  const demo=location.pathname==='/owner-result.html';
  let report;
  if(demo){
    const params=new URLSearchParams(location.search);
    report=JSON.parse(localStorage.getItem('rescue.lucky')||'null') ||
      {active:params.get('lost')==='1'};
  }else{
    if(!slug)return;
    try{
      const res=await fetch('/api/order-email?hub=1',{method:'POST',cache:'no-store',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'missingPublic',slug})});
      if(!res.ok)return;
      report=await res.json();
    }catch{return}
  }
  if(!report?.active)return;
  const en=pet.profile_language==='en',banner=document.querySelector('.lost-banner');
  const card=banner.closest('.card'),hero=document.querySelector('header.hero');
  if(!hero)return;
  const panel=document.createElement('div');
  panel.style.cssText='max-width:600px;margin:auto;padding:12px;box-sizing:border-box;overflow-wrap:anywhere';
  hero.before(panel);panel.append(card);
  const title=banner.querySelector('.lb-title'),sub=banner.querySelector('.lb-sub');
  title.style.cssText='font-size:22px;line-height:1.3';
  title.textContent=en?pet.pet_name+' is missing':pet.pet_name+' 走失了';
  sub.style.cssText='white-space:pre-line;font-size:15px;color:#773533;margin:8px 0;line-height:1.5';
  sub.textContent=[report.area,report.seen?.replace('T',' '),report.note ||
    (en?'Please help me get home.':'請幫我回家。'),demo?(en?'Demo only':'僅供示範'):''].filter(Boolean).join('\n');
  const call=banner.querySelector('#lostAction');
  if(call.href.startsWith('tel:'))call.textContent=en?'Call owner':'致電主人';
};
