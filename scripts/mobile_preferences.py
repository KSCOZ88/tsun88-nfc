"""Remember the storefront language and start music when the browser permits."""


def install_preferences(page, replace_once):
    # The homepage can clear URL parameters before DOMContentLoaded. Read the
    # requested language early, using the same key as the policy pages.
    page = replace_once(page, """ let locale='en';
 // Every new visit starts in English. Language switches still work during this visit.
 try{localStorage.setItem('tsun88.locale',locale);}catch(_){}""", """ function savedLocale(){
  try{return localStorage.getItem('tsun88.locale');}catch(_){return null;}
 }
 const requested=new URLSearchParams(location.search).get('lang');
 const explicit=requested==='zh-Hant'||requested==='en';
 let locale=explicit?requested:savedLocale()==='zh-Hant'?'zh-Hant':'en';
 if(explicit)try{localStorage.setItem('tsun88.locale',locale);}catch(_){}""")
    page = replace_once(page, "  watch(document.querySelector('title'));syncAutoBreed();", """  watch(document.querySelector('title'));syncAutoBreed();
  // A policy page may change the preference before the browser restores Home.
  window.addEventListener('pageshow',event=>{
   if(!event.persisted||document.getElementById('tsunEnterGate')?.hidden!==false)return;
   const saved=savedLocale();
   if(saved==='en'||saved==='zh-Hant')setLocale(saved);
  });""")

    # Keep the original autoplay controller, including its first-gesture retry
    # and manual pause guard. Don't preload the track ahead of the opening tags.
    page = replace_once(page, '<audio id="tsunBgMusic" loop preload="auto" autoplay playsinline>',
                        '<audio id="tsunBgMusic" loop preload="none" playsinline>')
    page = replace_once(page, "audio.autoplay=true;audio.loop=true;audio.preload='auto';",
                        "audio.loop=true;audio.preload='none';")
    # Let the source element finish parsing and the opening tags get priority.
    page = replace_once(page, "  sync();play();\n  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{bindButtons();play();},{once:true});",
                        """  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{bindButtons();play();},{once:true});
  else play();""")
    # Keep the accessory sound independent from the optional background track.
    page = replace_once(page, '<audio id="tsunAccessoryChime" preload="auto" playsinline hidden src="',
                        '<audio id="tsunAccessoryChime" preload="none" playsinline hidden data-track="')
    page = replace_once(page, """  audio.loop=false;
  audio.preload='auto';
  audio.defaultMuted=false;""", """  audio.loop=false;
  audio.defaultMuted=false;""")
    page = replace_once(page, '      const attempt=audio.play();', """      if(!audio.hasAttribute('src'))audio.src=audio.dataset.track;
      const attempt=audio.play();""")
    return page
