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
      if(permissionHelp) permissionHelp.hidden=!['denied','unavailable','timeout','unsupported','insecure'].includes(state);
    }
    function showLocationHelp() {
      if(permissionHelp) {permissionHelp.hidden=false;permissionHelp.open=true;return;}
      const ua=navigator.userAgent||'';
      const ios=/iPad|iPhone|iPod/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
      const android=/Android/.test(ua);
      const iosChrome=ios&&/CriOS\//.test(ua);
      const embedded=/MicroMessenger|FBAN|FBAV|Instagram|Line\/|GSA\/|; wv\)/i.test(ua);
      const iosSafari=ios&&!embedded&&!/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)&&/Safari/.test(ua);
      const chrome=!ios&&!embedded&&/Chrome\//.test(ua)&&!/Edg|OPR|SamsungBrowser/.test(ua);
      const browser=iosChrome||chrome?'Chrome':iosSafari?'Safari':label('your browser','你使用的瀏覽器');
      const retry=label('I enabled location — try sharing again','已開啟定位，重試分享');
      const steps=[];
      let guide='https://support.google.com/chrome/answer/142065?co=GENIE.Platform%3DDesktop&hl='+ (en?'en':'zh-Hant');
      let title=label('How to allow location access','如何開啟定位權限');
      let note=label('Your browser and device control location permission. This page cannot change a blocked permission for you. Check both settings below, then retry.','定位權限由瀏覽器及裝置控制，網頁不能代你更改已封鎖的權限。請依下列步驟檢查，再重試。');
      if(ios) {
        title=iosChrome?label('Chrome on iPhone / iPad: enable location','iPhone / iPad 的 Chrome：開啟定位')
          :iosSafari?label('Safari on iPhone / iPad: enable location','iPhone / iPad 的 Safari：開啟定位')
          :label('iPhone / iPad: enable location','iPhone / iPad：開啟定位');
        note=label('If location was blocked, iOS may not show another permission prompt. A web page cannot open iPhone Settings or reset that permission. Open Settings yourself and follow these steps.','如定位曾被拒絕，iOS 可能不會再次彈出詢問。網頁不能直接打開 iPhone「設定」或重設權限；請手動打開「設定」，依下列步驟開啟。');
        steps.push(label('Open the iPhone / iPad Settings app → Privacy & Security → Location Services. Turn Location Services on.','打開 iPhone / iPad「設定」→「私隱與保安／隱私權與安全性」→「定位服務」，開啟「定位服務」。'));
        if(iosChrome) {
          steps.push(label('In the Location Services list, select Chrome → While Using the App (or Ask Next Time). You can also find this under Settings → Apps → Chrome → Location on newer iOS versions.','在「定位服務」清單選擇「Chrome」→「使用 App 期間」（或「下次詢問」）。較新 iOS 亦可從「設定」→「App」→「Chrome」→「位置」進入。'));
          steps.push(label('Return here and tap “I enabled location — try sharing again”. If Chrome asks whether this website may use your location, choose Allow.','返回此頁，按「已開啟定位，重試分享」。如 Chrome 詢問此網站是否可使用位置，請選「允許」。'));
          steps.push(label('Still blocked, or no website permission control is available in Chrome? Copy the profile link below, open Safari, paste it into the address bar, and try sharing there. In Safari, Page Menu → Website Settings → Location can be set to Ask or Allow.','若仍被封鎖，或 Chrome 沒有可調整的網站定位選項，請複製下方檔案連結，開啟 Safari 並貼到網址列，再分享位置。Safari 可從網址列的「頁面選單」→「網站設定」→「位置」，改為「詢問」或「允許」。'));
          guide='https://support.google.com/chrome/answer/142065?co=GENIE.Platform%3DiOS&hl='+(en?'en':'zh-Hant');
        } else {
          steps.push(label('In the Location Services list, select Safari Websites → While Using the App (or Ask Next Time). If you use another browser, allow that browser too.','在「定位服務」清單選擇「Safari 網站」→「使用 App 期間」（或「下次詢問」）。如使用其他瀏覽器，也請允許該瀏覽器使用位置。'));
          if(!iosSafari) steps.push(label('If this page is inside another app, copy the profile link below, open Safari, and paste the link into its address bar.','如目前在其他 App 內開啟此頁，請複製下方檔案連結，開啟 Safari，再貼到網址列。'));
          steps.push(label('In Safari, open Page Menu beside the address → Website Settings → Location → Ask or Allow. If needed, also check Settings → Apps → Safari → Location.','在 Safari 點網址旁的「頁面選單」→「網站設定」→「位置」→「詢問」或「允許」。亦可檢查「設定」→「App」→「Safari」→「位置」。'));
          steps.push(label('Return to the profile and try sharing again. Choose Allow when asked.','返回寵物檔案並重試分享位置；如出現詢問，請選「允許」。'));
          guide='https://support.apple.com/'+(en?'en-us':'zh-hk')+'/guide/iphone/iphb01fc3c85/ios';
        }
      } else if(android) {
        title=chrome?label('Chrome on Android: enable location','Android 的 Chrome：開啟定位'):label('Android: enable location','Android：開啟定位');
        steps.push(label('Open Android Settings → Location and turn Use location on.','打開 Android「設定」→「位置／定位」，開啟定位功能。'));
        steps.push(label('Open Settings → Apps → '+browser+' → Permissions → Location, and allow location while using the app. Menu names vary by phone.','在手機「設定」→「應用程式」→「'+browser+'」→「權限」→「位置」，允許使用期間存取位置。選單名稱會因手機而異。'));
        steps.push(chrome?label('In Chrome, open ⋮ → Settings → Site settings → Location. Allow sites to ask; find this website under blocked sites and allow its location permission.','在 Chrome 點「⋮」→「設定」→「網站設定」→「位置」，允許網站詢問；如本網站在封鎖清單，請將其定位權限改為允許。')
          :label('In the browser’s settings for this website, allow Location. If this page is inside another app, copy its link below and open it in Chrome.','在瀏覽器的本網站設定中允許「位置」。如在其他 App 內開啟此頁，請複製下方連結並在 Chrome 開啟。'));
        steps.push(label('Return here and try sharing again. Choose Allow when asked.','返回此頁並重試分享位置；如出現詢問，請選「允許」。'));
        guide='https://support.google.com/chrome/answer/142065?co=GENIE.Platform%3DAndroid&hl='+(en?'en':'zh-Hant');
      } else {
        steps.push(label('Open this website’s permissions from your browser’s address bar or site settings. Set Location to Ask or Allow, if available.','從瀏覽器網址列或網站設定打開本網站的權限，將「位置」改為「詢問」或「允許」（如有此選項）。'));
        steps.push(label('In your computer’s Privacy / Location settings, turn Location Services on and allow your browser to use them.','在電腦的「私隱／隱私權」及「位置」設定中，開啟定位服務並允許瀏覽器使用。'));
        steps.push(label('Return here and try sharing again. If this browser cannot provide location, copy the link below and open it in Safari or Chrome.','返回此頁並重試。如瀏覽器仍無法定位，請複製下方連結，在 Safari 或 Chrome 開啟。'));
        if(/Safari/.test(ua)&&!chrome) guide='https://support.apple.com/guide/personal-safety/manage-location-services-settings-ips9bf20ad2f/web';
      }
      permissionHelp=document.createElement('details');
      permissionHelp.id='share-scan-location-help';
      permissionHelp.open=true;
      permissionHelp.dataset.device=ios?(iosChrome?'ios-chrome':iosSafari?'ios-safari':'ios-other'):android?(chrome?'android-chrome':'android-other'):'desktop';
      permissionHelp.setAttribute('style','border:1px solid #d7c7b9;padding:14px;line-height:1.6;overflow-wrap:anywhere;');
      const heading=document.createElement('summary'),content=document.createElement('div'),explanation=document.createElement('p'),list=document.createElement('ol');
      heading.textContent=title;
      heading.setAttribute('style','font-weight:700;');
      explanation.textContent=note;
      list.setAttribute('style','padding-left:24px;margin:12px 0;');
      for(const text of steps) {
        const item=document.createElement('li');item.textContent=text;item.setAttribute('style','margin:9px 0;');list.append(item);
      }
      const precise=document.createElement('p');
      precise.textContent=label('Precise Location is optional. Turn it on for a more accurate map pin, or leave it off to share an approximate location. Nothing is shared until you allow access and choose to share.','「精確位置」可自行選擇：開啟可提高地圖位置準確度，關閉則分享概略位置。只有你允許定位並選擇分享後，才會傳送位置。');
      const actions=document.createElement('div'),retryButton=document.createElement('button'),copyButton=document.createElement('button');
      actions.setAttribute('style','display:flex;flex-wrap:wrap;gap:10px;');
      retryButton.type=copyButton.type='button';
      retryButton.textContent=retry;
      retryButton.onclick=()=>button.onclick();
      copyButton.textContent=label('Copy profile link','複製檔案連結');
      copyButton.setAttribute('aria-describedby','share-scan-copy-status');
      const copyStatus=document.createElement('p'),linkField=document.createElement('input');
      copyStatus.id='share-scan-copy-status';
      copyStatus.setAttribute('aria-live','polite');
      linkField.type='text';linkField.readOnly=true;linkField.hidden=true;
      linkField.value=location.href;
      linkField.setAttribute('aria-label',label('Profile link — copy and paste into your browser','寵物檔案連結：可複製並貼到瀏覽器'));
      linkField.setAttribute('style','box-sizing:border-box;max-width:100%;width:100%;font-size:16px;padding:10px;border:1px solid #88796d;border-radius:8px;');
      copyButton.onclick=async()=>{
        try {
          if(!navigator.clipboard?.writeText) throw new Error('clipboard_unavailable');
          await navigator.clipboard.writeText(location.href);
          copyStatus.textContent=label('Link copied. Open '+(ios?'Safari':'Safari or Chrome')+' and paste it into the address bar, then choose to share your location there.','連結已複製。請開啟 '+(ios?'Safari':'Safari 或 Chrome')+' 並貼到網址列，再選擇分享位置。');
          linkField.hidden=true;
        } catch {
          linkField.hidden=false;linkField.focus();linkField.select();
          copyStatus.textContent=label('Copy the selected link below (or touch and hold it), then paste it into Safari or Chrome.','請複製下方已選取的連結（或長按複製），再貼到 Safari 或 Chrome。');
        }
      };
      const official=document.createElement('a');
      official.href=guide;official.target='_blank';official.rel='noopener noreferrer';
      official.textContent=label('Open the official location settings guide','查看官方定位設定教學');
      official.setAttribute('style','display:inline-block;margin-top:12px;color:#245665;text-decoration:underline;');
      actions.append(retryButton,copyButton);
      content.append(explanation,list);
      if(ios||android) content.append(precise);
      content.append(actions,copyStatus,linkField,official);
      permissionHelp.append(heading,content);panel.append(permissionHelp);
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
        show('denied',label('Location permission is blocked or was not allowed. No location was shared. Follow the settings steps below, then try again. You can still call the owner.','定位權限未獲允許，尚未分享位置。請按下方步驟開啟定位，再重試分享。你仍可致電主人。'),retryLabel);
      } else if (code===3) {
        show('timeout',label('Getting your location timed out. No location was shared. Please try again or call the owner.','定位逾時，尚未分享位置。請重試，或直接致電主人。'),retryLabel);
      } else {
        show('unavailable',label('Your location is temporarily unavailable. Check that location services and your connection are on, then try again or call the owner.','暫時無法取得位置。請確認手機定位服務及網絡已開啟，再重試或直接致電主人。'),retryLabel);
      }
      showLocationHelp();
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
        showLocationHelp();
        return;
      }
      if (!navigator.geolocation) {
        show('unsupported',label('This browser cannot get your location. Open this page in Safari or Chrome, or call the owner above.','此瀏覽器不支援定位。請在 Safari 或 Chrome 開啟此頁，或使用上方按鈕致電主人。'),retryLabel);
        showLocationHelp();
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
