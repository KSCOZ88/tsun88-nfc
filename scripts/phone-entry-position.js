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
    const entryStep=['name','decor-back'].includes(builder.dataset.step);
    if(!entryStep){
      builder.toggleAttribute('data-entry-keyboard',false);
      if(height()>restingHeight)restingHeight=height();
      return;
    }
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
  builder.addEventListener('focusout',event=>{
    if(event.target.matches(fields)&&!event.relatedTarget?.matches(fields)){
      builder.toggleAttribute('data-entry-keyboard',false);
    }
  });
  builder.addEventListener('keydown',event=>{
    const field=event.target;
    if(!field.matches(fields)||(!mobile.matches&&field.id!=='firstName'))return;
    if(event.key!=='Enter'||event.isComposing||event.keyCode===229)return;
    event.preventDefault();
    field.blur();
  });

  // On the mobile back step the same live board flows from the contact form
  // into the charm choices and sticks there. Only navigation or a breakpoint
  // change can move the board in the DOM.
  const preview=builder.querySelector('.preview-stack');
  const controls=builder.querySelector('.controls');
  const charms=builder.querySelector('#decorGridBack');
  function placePreview(){
    const anchor=mobile.matches&&builder.matches('.active[data-step="decor-back"]')?charms:controls;
    if(preview.nextElementSibling!==anchor)anchor.before(preview);
  }
  new MutationObserver(()=>{placePreview();updateKeyboard();}).observe(builder,{attributes:true,attributeFilter:['data-step','class']});
  mobile.addEventListener('change',()=>{placePreview();updateKeyboard();});
  placePreview();

  // Keep the existing mobile header behaviour while the contact form is read.
  const contact=builder.querySelector('.back-contact-box');
  if(contact&&'IntersectionObserver' in window){
    new IntersectionObserver(([entry])=>{
      const rect=entry.boundingClientRect;
      builder.toggleAttribute('data-past-contact',rect.height>0&&rect.bottom<=0);
    }).observe(contact);
  }
}
