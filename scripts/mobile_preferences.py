"""Keep the storefront language and load audio only on an explicit request."""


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

    # Keep audio URLs out of all preloadable attributes, including on Safari.
    page = replace_once(page,
        '<audio id="tsunBgMusic" loop preload="auto" autoplay playsinline>\n  <source src="',
        '<audio id="tsunBgMusic" loop preload="none" playsinline data-track="')
    page = replace_once(page,
        '.mp3" type="audio/mpeg">\n</audio>\n\n<button id="tsunMusicBtn"',
        '.mp3"></audio>\n\n<button id="tsunMusicBtn"')
    page = replace_once(page, '    window.tsunMusic?.playFromGesture();\n', '')
    start = page.index('<script id="tsun88-music-controller">')
    end = page.index('</script>', start)
    page = replace_once(page, page[start:end], """<script id="tsun88-music-controller">
(()=>{
  const audio=document.getElementById('tsunBgMusic');
  const main=document.getElementById('tsunMusicBtn');
  if(!audio||!main)return;
  audio.volume=.75;
  let intro=null;
  function sync(){
    const playing=!audio.paused&&!audio.ended&&!audio.muted;
    const zh=document.documentElement.lang==='zh-Hant';
    const title=zh?(playing?'暫停背景音樂':'播放背景音樂')
                  :(playing?'Pause background music':'Play background music');
    audio.dataset.playback=playing?'playing':audio.hasAttribute('src')?'paused':'ready';
    for(const button of [main,intro]){
      if(!button)continue;
      button.title=title;
      button.setAttribute('aria-label',title);
      button.setAttribute('aria-pressed',String(playing));
    }
    main.textContent=playing?'⏸':'♪';
    const label=intro?.querySelector('span');
    if(label)label.textContent=zh?(playing?'音樂已開啟':'音樂已關閉'):(playing?'Music on':'Music off');
  }
  function toggle(){
    if(!audio.paused){audio.pause();sync();return;}
    if(!audio.hasAttribute('src'))audio.src=audio.dataset.track;
    // Keep play() inside the click, with no deferred retries on other gestures.
    try{Promise.resolve(audio.play()).then(sync,sync);}catch(_){sync();}
  }
  function bind(button){
    if(!button)return;
    button.setAttribute('translate','no');
    button.addEventListener('click',toggle);
  }
  bind(main);
  function bindIntro(){
    intro=document.getElementById('tsunIntroSound');
    bind(intro);sync();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bindIntro,{once:true});
  else bindIntro();
  for(const type of ['playing','pause','ended','error','volumechange'])audio.addEventListener(type,sync);
  window.addEventListener('tsun-language-change',sync);
  window.addEventListener('pageshow',sync);
  sync();
})();
""")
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
