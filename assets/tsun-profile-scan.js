(() => {
  'use strict';
  const endpoint = '/api/order-email?profileScan=1';
  const pause = ms => new Promise(resolve => setTimeout(resolve,ms));

  window.startProfileScan = function startProfileScan(slug, language) {
    if (window.top!==window.self || !/^\/p\//.test(location.pathname) && location.pathname!=='/lucky88.html') return;
    const panel=document.getElementById('share-scan');
    if (!panel || panel.dataset.started || !/^[0-9A-F]{12}$/.test(slug)) return;
    if (document.visibilityState!=='visible') {
      document.addEventListener('visibilitychange',()=>startProfileScan(slug,language),{once:true});
      return;
    }
    panel.dataset.started='1';
    const en=language==='en';
    const label=(english,chinese)=>en?english:chinese;
    const button=panel.querySelector('button'), status=panel.querySelector('[role=status]');
    const samples=panel.querySelector('details'), sampleBody=samples.querySelector('div');
    const shareLabel=label('Share my location with the owner','分享位置給主人');
    const retryLabel=label('Try sharing my location again','重試分享位置');
    const retryMailLabel=label('Retry sending the location email','重試寄出位置電郵');
    status.id='share-scan-status';
    status.setAttribute('aria-atomic','true');
    button.setAttribute('aria-describedby',status.id);
    function show(state,message,text=shareLabel,disabled=false) {
      panel.dataset.locationState=state;
      status.textContent=message;
      button.textContent=text;
      button.disabled=disabled;
      button.setAttribute('aria-busy',state==='locating'||state==='sending'?'true':'false');
    }
    show('idle',label('If your browser asks for location access, choose Allow. Your location will then be emailed to the owner.','如瀏覽器詢問定位權限，請選擇「允許」。成功定位後，位置會以電郵傳送給主人。'));
    samples.querySelector('summary').textContent=label('Preview the owner’s emails','查看主人收到的郵件樣式');
    const key='tsun.profile.scan.'+slug;
    let visit;
    try {
      const saved=JSON.parse(sessionStorage.getItem(key));
      if (saved?.created>Date.now()-120000 && /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(saved.id)) visit=saved;
    } catch {}
    visit ||= {id:crypto.randomUUID(),created:Date.now(),samples:{}};
    visit.samples ||= {};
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
          if (!r.ok) {
            const data=await r.json().catch(()=>({}));
            throw Object.assign(new Error(data.error||'network'),{retryable:r.status>=500,status:r.status});
          }
          const data=await r.json();
          if (data.sample) {
            visit.samples[kind]=data.sample;
            save();renderSamples();
          }
          if (r.status!==202 || attempt===2) return data;
        } catch (error) { if (error.retryable===false || attempt===2) throw error; }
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
    // Keep an allowed location in memory only. A network retry must send the same
    // position and visit ID: the server records one location email per visit.
    let pendingPosition=null, busy=false;
    async function sendPosition() {
      busy=true;
      show('sending',label('Sending your location to the owner…','正在將位置傳送給主人…'),shareLabel,true);
      try {
        const opened=await open();
        if (!opened.available) throw new Error('owner_unavailable');
        // A connection can drop after the server has recorded the email. Keep
        // only a receipt marker across reloads, never the allowed coordinates.
        visit.submitted=true;
        visit.created=Date.now();
        save();
        const result=await post('location',pendingPosition);
        if (!result.available) throw new Error('owner_unavailable');
        if (result.capture && result.delivered) {
          delete visit.submitted;
          save();
          pendingPosition=null;
          show('preview',label('Location added to the preview email below. No real email was sent.','位置已加入下方的測試郵件，未寄出真實電郵。'),shareLabel,true);
        } else if (result.delivered) {
          visit.shared=true;
          delete visit.queued;
          delete visit.submitted;
          save();
          pendingPosition=null;
          show('sent',label('Your location has been shared. The location email was sent to the owner.','位置已分享，已向主人寄出位置電郵。'),label('Location shared','已分享位置'),true);
        } else {
          visit.queued=true;
          save();
          show('queued',label('Your location is saved, but the email is still waiting to be sent. You can retry sending it or call the owner.','位置已記錄，電郵仍在等待寄出。你可以重試寄出，或先致電主人。'),retryMailLabel);
        }
      } catch (error) {
        const message=error.status===429
          ? label('Please wait a moment before retrying the location email, or call the owner.','請稍候再重試寄出位置電郵，或直接致電主人。')
          : error.message==='owner_unavailable'
            ? label('The owner’s location email is currently unavailable. Please try again or call the owner above.','暫時無法向主人寄出位置電郵。請重試，或使用上方按鈕致電主人。')
            : label('We could not confirm that the location email was sent. Please retry sending it or call the owner.','暫時未能確認位置電郵已寄出。請重試寄出，或直接致電主人。');
        show('send-error',message,retryMailLabel);
      } finally {busy=false;}
    }
    function locationError(error) {
      busy=false;
      const code=error?.name==='SecurityError'?1:error?.code;
      if (code===1) {
        show('denied',label('Location permission is blocked or was not allowed, so no location was shared. Allow location access in your browser’s site settings and your phone’s location settings, then try again. You can still call the owner.','定位權限未獲允許，因此尚未分享位置。請在瀏覽器的網站設定及手機定位設定中允許定位，再按「重試分享位置」。你仍可致電主人。'),retryLabel);
      } else if (code===3) {
        show('timeout',label('Getting your location timed out. No location was shared. Please try again or call the owner.','定位逾時，尚未分享位置。請重試，或直接致電主人。'),retryLabel);
      } else {
        show('unavailable',label('Your location is temporarily unavailable. Check that location services and your connection are on, then try again or call the owner.','暫時無法取得位置。請確認手機定位服務及網絡已開啟，再重試或直接致電主人。'),retryLabel);
      }
    }
    button.onclick=()=>{
      if (busy || button.disabled || visit.shared) return;
      if (pendingPosition) {
        if (pendingPosition.timestamp<Date.now()-9*60*1000) {
          show(visit.queued?'queued':'expired',visit.queued
            ? label('Your location is saved and the email is still waiting to be sent. Please call the owner if it is urgent.','位置已記錄，電郵仍在等待寄出。如需即時聯絡，請致電主人。')
            : label('This location has expired. Reload the profile to share a fresh location, or call the owner.','這次定位已過期。請重新載入檔案後分享最新位置，或直接致電主人。'),shareLabel,true);
        } else sendPosition();
        return;
      }
      if (window.isSecureContext===false) {
        show('insecure',label('Location needs a secure connection. Reopen the original pet profile link in your browser, or call the owner.','定位需要安全連線。請在瀏覽器重新開啟原本的寵物檔案連結，或直接致電主人。'),retryLabel);
        return;
      }
      if (!navigator.geolocation) {
        show('unsupported',label('This browser cannot get your location. Open this page in Safari or Chrome, or call the owner above.','此瀏覽器不支援定位。請在 Safari 或 Chrome 開啟此頁，或使用上方按鈕致電主人。'),retryLabel);
        return;
      }
      busy=true;
      show('locating',label('Choose Allow if your browser asks. Getting your location…','如瀏覽器詢問，請選擇「允許」。正在取得位置…'),shareLabel,true);
      // Call directly in the click gesture, before any promise or network wait,
      // so the browser can display its native permission prompt immediately.
      try {
        navigator.geolocation.getCurrentPosition(p=>{
          const coords=p?.coords;
          const position={latitude:coords?.latitude,longitude:coords?.longitude,accuracy:coords?.accuracy,timestamp:p?.timestamp};
          if (!Object.values(position).every(Number.isFinite) || Math.abs(position.latitude)>90 || Math.abs(position.longitude)>180 || position.accuracy<0 || position.timestamp<Date.now()-9*60*1000 || position.timestamp>Date.now()+120000) {
            locationError({code:2});
            return;
          }
          pendingPosition=position;
          sendPosition();
        },locationError,{enableHighAccuracy:true,timeout:15000,maximumAge:0});
      } catch (error) {locationError(error);}
    };
    if (visit.shared) show('sent',label('Your location was already shared and emailed to the owner for this visit.','這次開啟檔案時已分享位置，並已向主人寄出電郵。'),label('Location shared','已分享位置'),true);
    else if (visit.queued) show('queued',label('Your location is saved, but the email is still waiting to be sent. You can call the owner above.','位置已記錄，電郵仍在等待寄出。你可以使用上方按鈕致電主人。'),label('Location saved','已記錄位置'),true);
    else if (visit.submitted) show('unconfirmed',label('The previous location email could not be confirmed. Please call the owner, or reopen the profile after two minutes to share a fresh location.','上次位置電郵的寄送結果尚未確認。請先致電主人，或於兩分鐘後重新開啟檔案，再分享最新位置。'),label('Delivery not confirmed','寄送結果待確認'),true);
  };
})();
