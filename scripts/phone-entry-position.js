// Allow native keyboard panning while typing, then restore the tapped field on dismissal.
function bindOwnerContactReview(input){
  const builder=input.closest('#customize');
  const mobile=matchMedia('(max-width:760px)');
  const viewport=window.visualViewport;

  let entry=null, restoreFrame=0, expiry=0;

  function cancelRestore(){
    entry=null;
    if(restoreFrame)cancelAnimationFrame(restoreFrame);
    if(expiry)clearTimeout(expiry);
    restoreFrame=expiry=0;
  }
  function settle(){
    if(!entry)return;
    const height=viewport?.height??window.innerHeight;
    if(height<entry.height-75){entry.keyboard=true;return;}
    if(!entry.ended&&!entry.keyboard)return;
    if(restoreFrame)cancelAnimationFrame(restoreFrame);
    restoreFrame=requestAnimationFrame(()=>{
      restoreFrame=0;
      if(!entry||!mobile.matches||!builder.matches('.active[data-step="decor-back"]'))return;
      if((viewport?.height??window.innerHeight)<entry.height-75)return;
      const delta=input.getBoundingClientRect().top-entry.top;
      if(Math.abs(delta)>1)window.scrollBy({top:delta,behavior:'instant'});
      // Safari may deliver its last native pan after blur and the first resize.
      if(expiry)clearTimeout(expiry);
      expiry=setTimeout(cancelRestore,700);
    });
  }
  input.addEventListener('pointerdown',()=>{
    if(!mobile.matches||document.activeElement===input)return;
    cancelRestore();
    entry={top:input.getBoundingClientRect().top,height:viewport?.height??window.innerHeight,
      keyboard:false,ended:false};
  });
  input.addEventListener('blur',event=>{
    if(!entry)return;
    if(event.relatedTarget){cancelRestore();return;}
    entry.ended=true;
    settle();
  });
  (viewport??window).addEventListener('resize',settle);
  viewport?.addEventListener('scroll',settle);
  window.addEventListener('scroll',settle,{passive:true});
  // A deliberate swipe or navigation always takes precedence over restoring the field.
  for(const type of ['touchmove','wheel'])document.addEventListener(type,cancelRestore,{passive:true});
  document.addEventListener('pointerdown',event=>{
    if(event.target!==input&&event.target.closest?.('input,button,select,label,a,textarea,summary'))cancelRestore();
  },true);
  window.addEventListener('orientationchange',cancelRestore);
  function syncPreviewViewport(){
    if(!mobile.matches||!builder.hasAttribute('data-review-contact'))return;
    // Safari can pan the visible area down inside the layout viewport when typing.
    builder.style.setProperty('--contact-visual-top',(viewport?.offsetTop??0)+'px');
    builder.toggleAttribute('data-short-contact-view',(viewport?.height??window.innerHeight)<560);
  }
  // The name and phone fields share the same sticky preview.
  if(input.id==='ownerName'){
    (viewport??window).addEventListener('resize',syncPreviewViewport);
    viewport?.addEventListener('scroll',syncPreviewViewport);
    if('IntersectionObserver' in window){
      new IntersectionObserver(([entry])=>{
        if(!entry.isIntersecting&&(!entry.boundingClientRect.height||entry.boundingClientRect.bottom<=64)){
          builder.removeAttribute('data-review-contact');
        }
      },{rootMargin:'-64px 0px 0px'}).observe(input.closest('.back-contact-box'));
    }
  }
  input.addEventListener('focus',()=>{
    if(!mobile.matches)return;
    builder.toggleAttribute('data-review-contact',true);
    syncPreviewViewport();
  });
  input.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||event.isComposing||event.keyCode===229||!mobile.matches)return;
    event.preventDefault();
    input.blur();
  });
}
