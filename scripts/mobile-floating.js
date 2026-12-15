// Keep the existing mobile controls out of the design, checkout and help content.
(()=>{
  const style=document.createElement('style');
  style.textContent=`
    @media(max-width:760px){
      /* Use the gap already used by music on the name and phone steps.
         The profile step already reserves a space in its bottom toolbar. */
      header.topbar{z-index:23}
      body:not(.tsun-nfc-draft-open) #tsunMusicBtn{
        left:52%!important;top:10px!important;bottom:auto!important;
        z-index:24!important;box-shadow:none!important
      }
      body:has(dialog[open],[aria-modal="true"]:not([hidden]):not(dialog))
        :is(#tsunMusicBtn,.ts-whatsapp-chat,.ts-whatsapp-web),
      body:has(input:focus:not([type=radio],[type=checkbox],[type=file]),textarea:focus,[contenteditable="true"]:focus) #tsunMusicBtn,
      #tsunEnterGate .ts-whatsapp-chat[data-yield]:not(:focus-visible){
        visibility:hidden;pointer-events:none
      }
    }`;
  document.head.append(style);
  const gate=document.getElementById('tsunEnterGate');
  const chat=gate?.querySelector('.ts-whatsapp-chat');
  if(!chat || !window.IntersectionObserver)return;
  const mobile=matchMedia('(max-width:760px)');
  let observer;
  // Watch only the corner occupied by chat, without work on every scroll frame.
  function watchCorner(){
    observer?.disconnect();
    chat.removeAttribute('data-yield');
    if(!mobile.matches || gate.hidden || !gate.isConnected)return;
    const rect=chat.getBoundingClientRect();
    if(!rect.width)return;
    const blocked=new Set();
    const margin=[rect.top,innerWidth-rect.right,innerHeight-rect.bottom,rect.left]
      .map(space=>-Math.max(0,Math.floor(space)-3)+'px').join(' ');
    observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(entry.isIntersecting)blocked.add(entry.target);
        else blocked.delete(entry.target);
      }
      chat.toggleAttribute('data-yield',blocked.size>0);
    },{rootMargin:margin});
    gate.querySelectorAll('#lt-demo h2,.lt-pause,.lt-step,.lt-note,.lt-dots,.lt-mails,'+
      '.ts-profile-heading,.ts-book-rail,.ts-book-navigation,.ts-book-hint,.ts-tag-description,'+
      '.ts-help-grid summary,.ts-help-grid p,.ts-help-grid a,.ts-help-legal a')
      .forEach(node=>observer.observe(node));
  }
  let next;
  function schedule(){
    cancelAnimationFrame(next);
    next=requestAnimationFrame(watchCorner);
  }
  schedule();
  window.addEventListener('resize',schedule);
  new MutationObserver(schedule).observe(gate,{childList:true,attributes:true,attributeFilter:['hidden']});
})();
