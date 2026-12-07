// The browser owns the document's scroll position throughout contact entry.
function bindBuilderEntry(builder){
  if(builder.dataset.entryBound)return;
  builder.dataset.entryBound='1';
  const mobile=matchMedia('(max-width:760px)');
  const viewport=window.visualViewport??window;
  const height=()=>viewport.height??window.innerHeight;
  const fields='#firstName,#ownerName,#ownerPhone';
  let restingHeight=height();

  function updateKeyboard(){
    const active=document.activeElement;
    const editing=builder.contains(active)&&active.matches(fields);
    const wasOpen=builder.hasAttribute('data-entry-keyboard');
    const open=mobile.matches&&(editing||wasOpen)&&restingHeight-height()>90;
    builder.toggleAttribute('data-entry-keyboard',open);
    if(!open&&!editing)restingHeight=height();
  }
  viewport.addEventListener('resize',updateKeyboard);
  builder.addEventListener('focusin',event=>{
    if(event.target.matches(fields)&&!builder.hasAttribute('data-entry-keyboard')){
      restingHeight=Math.max(restingHeight,height());
    }
    updateKeyboard();
  });
  builder.addEventListener('keydown',event=>{
    const field=event.target;
    if(!field.matches(fields)||(!mobile.matches&&field.id!=='firstName'))return;
    if(event.key!=='Enter'||event.isComposing||event.keyCode===229)return;
    event.preventDefault();
    field.blur();
  });

  // Pin the full-size preview only after the entire contact form has scrolled
  // above the screen. Pinning does not change its space in the document.
  const contact=builder.querySelector('.back-contact-box');
  if(contact&&'IntersectionObserver' in window){
    new IntersectionObserver(([entry])=>{
      const rect=entry.boundingClientRect;
      builder.toggleAttribute('data-past-contact',rect.height>0&&rect.bottom<=0);
    }).observe(contact);
  }
}
