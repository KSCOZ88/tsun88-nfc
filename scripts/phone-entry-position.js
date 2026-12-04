// Let the browser handle contact-field scrolling as the mobile keyboard opens and closes.
function bindOwnerContactReview(input){
  const builder=input.closest('#customize');
  const mobile=matchMedia('(max-width:760px)');
  const viewport=window.visualViewport;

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
