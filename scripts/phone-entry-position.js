// Keep the field being reviewed clear of the mobile preview and navigation.
function bindOwnerContactReview(input){
  const builder=input.closest('#customize');
  const contact=input.closest('.back-contact-box');
  const field=input.closest('.field');
  const reviewEnd=input.id==='ownerName'?input:contact.querySelector('.phone-confirm-check');
  const mobile=matchMedia('(max-width:760px)');
  const viewport=window.visualViewport;
  let editing=false,minimumHeight=0,frame=0;

  function syncPreviewViewport(){
    if(!mobile.matches||!builder.hasAttribute('data-review-contact'))return;
    // Safari can pan the visible area down inside the layout viewport when typing.
    builder.style.setProperty('--contact-visual-top',(viewport?.offsetTop??0)+'px');
    builder.toggleAttribute('data-short-contact-view',(viewport?.height??window.innerHeight)<560);
  }
  // Both fields share a single sticky preview, even while the keyboard is closing.
  if(input.id==='ownerName'){
    (viewport??window).addEventListener('resize',syncPreviewViewport);
    viewport?.addEventListener('scroll',syncPreviewViewport);
  }
  function stopReview(){
    editing=false;
    cancelAnimationFrame(frame);
    frame=0;
  }
  function revealControls(){
    frame=0;
    if(!editing||!mobile.matches||!builder.matches('.active[data-step="decor-back"]'))return;
    const nav=builder.querySelector('.mobile-builder-nav');
    const footer=builder.querySelector('.action-row');
    const viewTop=viewport?.offsetTop??0;
    const top=Math.max(viewTop,document.querySelector('.topbar').getBoundingClientRect().bottom,
      nav?.getBoundingClientRect().bottom??0)+8;
    const bottom=Math.min(viewTop+(viewport?.height??window.innerHeight),
      footer.getBoundingClientRect().top)-8;
    const start=field.getBoundingClientRect().top;
    const end=reviewEnd.getBoundingClientRect().bottom;
    const inputRect=input.getBoundingClientRect();
    // If the keyboard leaves very little space, give the editable field priority.
    const fits=end-start<=bottom-top;
    const first=fits?start:inputRect.top;
    const last=fits?end:inputRect.bottom;
    const distance=first<top?first-top:Math.max(0,last-bottom);
    if(bottom>top&&Math.abs(distance)>1)window.scrollBy({top:distance,behavior:'instant'});
  }
  function scheduleReveal(){
    if(editing&&!frame)frame=requestAnimationFrame(revealControls);
  }
  input.addEventListener('focus',()=>{
    if(!mobile.matches)return;
    builder.toggleAttribute('data-review-contact',true);
    syncPreviewViewport();
    editing=true;
    minimumHeight=viewport?.height??window.innerHeight;
    scheduleReveal();
  });
  input.addEventListener('input',scheduleReveal);
  input.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||event.isComposing||event.keyCode===229||!mobile.matches)return;
    event.preventDefault();
    input.blur();
  });
  input.addEventListener('blur',event=>{
    if(event.relatedTarget)stopReview();
    else scheduleReveal();
  });
  viewport?.addEventListener('resize',()=>{
    if(!editing)return;
    const height=viewport.height;
    if(document.activeElement===input||height>minimumHeight)scheduleReveal();
    minimumHeight=Math.min(minimumHeight,height);
  });
  if('ResizeObserver' in window){
    new ResizeObserver(scheduleReveal).observe(builder.querySelector('.preview-stack'));
  }
  // The customer's next gesture takes precedence, including during keyboard dismissal.
  document.addEventListener('touchmove',stopReview,{capture:true,passive:true});
  document.addEventListener('wheel',stopReview,{capture:true,passive:true});
  document.addEventListener('pointerdown',event=>{if(event.target!==input)stopReview();},true);
  document.addEventListener('focusin',event=>{if(event.target!==input)stopReview();});
  if('IntersectionObserver' in window){
    new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting&&(!entry.boundingClientRect.height||entry.boundingClientRect.bottom<=64)){
        builder.removeAttribute('data-review-contact');
        stopReview();
      }
    },{rootMargin:'-64px 0px 0px'}).observe(contact);
  }
}
