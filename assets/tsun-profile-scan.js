(() => {
  'use strict';
  const endpoint = '/api/order-email?profileScan=1';
  const pause = ms => new Promise(resolve => setTimeout(resolve,ms));

  window.startProfileScan = function startProfileScan(slug, language) {
    if (window.top!==window.self || !/^\/p\//.test(location.pathname) && location.pathname!=='/lucky88.html') return;
    const panel=document.getElementById('share-scan');
    if (panel.dataset.started || !/^[0-9A-F]{12}$/.test(slug)) return;
    if (document.visibilityState!=='visible') {
      document.addEventListener('visibilitychange',()=>startProfileScan(slug,language),{once:true});
      return;
    }
    panel.dataset.started='1';
    const en=language==='en';
    const label=(english,chinese)=>en?english:chinese;
    const button=panel.querySelector('button'), status=panel.querySelector('[role=status]');
    const samples=panel.querySelector('details'), sampleBody=samples.querySelector('div');
    button.textContent=label('Share my location with the owner','把我現在的位置發給主人');
    samples.querySelector('summary').textContent=label('Preview the owner’s emails','查看主人收到的郵件樣式');
    const key='tsun.profile.scan.'+slug;
    let visit;
    try {
      const saved=JSON.parse(sessionStorage.getItem(key));
      if (saved?.created>Date.now()-120000 && typeof saved.id==='string') visit=saved;
    } catch {}
    visit ||= {id:crypto.randomUUID(),created:Date.now(),samples:{}};
    const save=()=>{try{sessionStorage.setItem(key,JSON.stringify(visit));}catch{}};
    save();
    let zone;
    try{zone=Intl.DateTimeFormat().resolvedOptions().timeZone;}catch{}
    function renderSamples() {
      const mails=Object.values(visit.samples || {});
      if (!mails.length) return;
      samples.hidden=false;
      samples.open=true;
      sampleBody.replaceChildren();
      for(const mail of mails){
        const title=document.createElement('strong'), text=document.createElement('p');
        title.textContent=mail.subject;
        for (const line of mail.text.split('\n')) {
          if (line.startsWith('https://www.google.com/maps/search/?api=1&query=')) {
            const a=document.createElement('a'); a.href=line; a.target='_blank'; a.rel='noopener noreferrer';
            a.textContent=label('Open in Google Maps','在 Google 地圖查看');text.append(a);
          } else {text.append(document.createTextNode(line));}
          text.append(document.createElement('br'));
        }
        sampleBody.append(title,text);
      }
    }
    async function post(kind,position={}) {
      const payload=JSON.stringify({kind,slug,visit:visit.id,zone,...position});
      for (let attempt=0;attempt<3;attempt++) {
        try {
          const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:payload,keepalive:true});
          if (!r.ok && r.status<500) return {available:false};
          if (!r.ok) throw new Error();
          const data=await r.json();
          if (data.sample) {
            visit.samples[kind]=data.sample;
            save();renderSamples();
          }
          if (r.status!==202 || attempt===2) return data;
        } catch { if (attempt===2) throw new Error('network'); }
        await pause(attempt===0?1100:11000);
      }
    }
    let opening;
    const open=()=>{
      if (!opening) opening=post('open').then(result=>{
        if(result.available){
          panel.hidden=false;
          if(result.capture){
            panel.querySelector('small').textContent=label('Test preview · emails appear here','測試預覽 · 郵件內容顯示在此頁');
            renderSamples();
          }
        }
        return result;
      }).catch(()=>{opening=null;return {available:false};});
      return opening;
    };
    open(); window.addEventListener('online',open);
    button.onclick=()=>{
      if (!navigator.geolocation) {status.textContent=label('This browser cannot get your location. You can call the owner above.','此瀏覽器無法定位，你可以使用上方按鈕致電主人。');return;}
      button.disabled=true;
      status.textContent=label('Getting your location…','正在取得手機位置…');
      navigator.geolocation.getCurrentPosition(async p=>{
        const position={latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy,timestamp:p.timestamp};
        try {
          await open();
          const result=await post('location',position);
          if (!result.available) throw new Error();
          status.textContent=result.capture?label('Location added to the preview email below.','位置已加入下方的測試郵件。'):
            result.delivered?label('Location email sent to the owner.','已向主人寄出位置電郵。'):
              label('Location saved. Email delivery is pending.','已記錄位置，電郵等待寄出。');
          if (result.delivered) {visit.shared=true;save();}
          else button.disabled=false;
        } catch {button.disabled=false;status.textContent=label('Could not send. Please try again or call the owner.','暫時無法送出，請再試或致電主人。');}
      },err=>{
        button.disabled=false;
        status.textContent=err.code===1?label('Location was not shared. You can still view the emergency contacts.','你沒有分享位置，仍可查看緊急聯絡資料。'):
          label('Location unavailable. Try again or call the owner.','手機暫時無法定位，請再試或致電主人。');
      },{enableHighAccuracy:true,timeout:15000,maximumAge:0});
    };
    if (visit.shared) {button.disabled=true;status.textContent=label('Location already shared for this visit.','這次開啟檔案時已分享位置。');}
  };
})();
