(() => {
  'use strict';
  const endpoint = '/api/order-email?profileScan=1';
  // Consume the owner handoff immediately, even for a background tab.
  const ownerPreview = window.TsunProfileUrl?.ownerViewSlug?.();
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
    let permissionHelp;
    status.id='share-scan-status';
    status.setAttribute('aria-atomic','true');
    button.setAttribute('aria-describedby',status.id);
    function show(state,message,text=shareLabel,disabled=false) {
      panel.dataset.locationState=state;
      status.textContent=message;
      button.textContent=text;
      button.disabled=disabled;
      button.setAttribute('aria-busy',state==='locating'||state==='sending'?'true':'false');
      if(permissionHelp) permissionHelp.hidden=!['denied','unavailable'].includes(state);
    }
    function showLocationHelp() {
      if(permissionHelp) {permissionHelp.hidden=false;return;}
      const ua=navigator.userAgent||'';
      const ios=/iPad|iPhone|iPod/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
      const android=/Android/.test(ua);
      const iosChrome=ios&&/CriOS\//.test(ua);
      const embedded=/MicroMessenger|FBAN|FBAV|Instagram|Line\/|GSA\/|; wv\)/i.test(ua);
      const iosSafari=ios&&!embedded&&!/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)&&/Safari/.test(ua);
      const chrome=!ios&&!embedded&&/Chrome\//.test(ua)&&!/Edg|OPR|SamsungBrowser/.test(ua);
      const hint=iosChrome
        ?label('Settings → Privacy & Security → Location Services: On → Chrome → While Using the App.\nStill blocked? Open this page in Safari.','設定 → 私隱與保安 → 定位服務：開啟 → Chrome → 使用 App 期間。\n仍無提示？請在 Safari 開啟此頁重試。')
        :iosSafari?label('Settings → Privacy & Security → Location Services: On; Safari Websites: While Using the App.\nSafari → Page Menu → Website Settings → Location: Allow.','設定 → 私隱與保安 → 定位服務：開啟；Safari 網站：使用 App 期間。\nSafari 頁面選單 → 網站設定 → 位置：允許。')
        :ios?label('Open this page in Safari and allow location.','請在 Safari 開啟此頁，並允許定位。')
        :android&&chrome?label('Android Settings → Location: On; Apps → Chrome → Permissions → Location: Allow.\nChrome → Site settings → Location → 8tsun8.com: Allow.','手機設定 → 位置：開啟；Chrome App 權限 → 位置：允許。\nChrome 網站設定 → 位置 → 8tsun8.com：允許。')
        :android?label('Open this page in Chrome and allow location.','請在 Chrome 開啟此頁，並允許定位。')
        :label('Browser site settings → Location → Allow.','瀏覽器網站設定 → 位置：允許。');
      permissionHelp=document.createElement('p');
      permissionHelp.id='share-scan-location-help';
      permissionHelp.dataset.device=ios?(iosChrome?'ios-chrome':iosSafari?'ios-safari':'ios-other'):android?(chrome?'android-chrome':'android-other'):'desktop';
      permissionHelp.textContent=hint;
      permissionHelp.setAttribute('style','margin:8px 0 0;font-size:14px;line-height:1.5;text-align:left;white-space:pre-line;overflow-wrap:anywhere');
      panel.append(permissionHelp);
    }
    show('idle',label('Sharing emails the owner your phone’s location, time and estimated accuracy. If your browser asks, choose Allow to share.','分享後，主人會收到電郵，列明手機當時的位置、時間及估計誤差。如需授權，請點「允許」。'));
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
          if(result.capture){
            panel.querySelector('small').textContent=label('Test preview · emails appear here','測試預覽 · 郵件內容顯示在此頁');
            renderSamples();
          }
        }
        return result;
      }).catch(()=>{opening=null;return {available:false};});
      return opening;
    };
    if (ownerPreview !== slug) {
      open(); window.addEventListener('online',open);
    }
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
        show('denied',label('Location was not shared; allow location access and retry.','尚未分享位置，請允許定位後重試。'),retryLabel);
      } else if (code===3) {
        show('timeout',label('Location timed out; please retry.','定位逾時，請重試。'),retryLabel);
      } else {
        show('unavailable',label('Location is unavailable; turn on location services and retry.','暫時無法定位，請開啟定位服務後重試。'),retryLabel);
      }
      if(code!==3) showLocationHelp();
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
        show('insecure',label('Reopen this page over HTTPS to share your location.','請以 HTTPS 重新開啟此頁後分享位置。'),retryLabel);
        return;
      }
      if (!navigator.geolocation) {
        show('unsupported',label('This browser cannot locate you; use Safari or Chrome.','此瀏覽器無法定位，請改用 Safari 或 Chrome。'),retryLabel);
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
    // The share action is ready now; opening-notice delivery must not delay it.
    panel.hidden=false;
    const help=panel.parentElement?.querySelector('.lb-sub');
    if(help) help.textContent=label('Call my owner or share your approximate location.','請致電我的主人，或分享你的大概位置。');
  };
})();
