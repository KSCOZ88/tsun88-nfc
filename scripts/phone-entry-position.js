// Allow native keyboard panning while editing. Keep the *last visible* contact
// position through dismissal, including scroll events Safari sends after resize.
function bindBuilderEntry(builder){
  if(builder.dataset.entryBound)return;
  builder.dataset.entryBound='1';
  const mobile=matchMedia('(max-width:760px)');
  const viewport=window.visualViewport;
  const fields='#firstName,#ownerName,#ownerPhone';
  const contacts='#ownerName,#ownerPhone,#ownerPhoneConfirmed,#ownerCountry';
  const height=()=>viewport?.height??window.innerHeight;
  const visibleTop=field=>field.getBoundingClientRect().top-(viewport?.offsetTop??0);
  let restingHeight=height(), keyboardOpen=false, anchor=null;
  let settling=false, expiry=0, frame=0, browsing=false;
  let keyboardHeight=Infinity;

  function release(){
    anchor=null;
    settling=false;
    clearTimeout(expiry);
    cancelAnimationFrame(frame);
  }
  function remember(field){
    const top=visibleTop(field);
    release();
    anchor={field,top,step:builder.dataset.step};
  }
  function correct(){
    cancelAnimationFrame(frame);
    if(!anchor||!settling||keyboardOpen)return;
    frame=requestAnimationFrame(()=>{
      if(!anchor||!settling||!mobile.matches||!builder.classList.contains('active')||builder.dataset.step!==anchor.step)return;
      const delta=visibleTop(anchor.field)-anchor.top;
      const scroller=anchor.step==='decor-back'?document.body:window;
      if(Math.abs(delta)>1)scroller.scrollBy({top:delta,behavior:'instant'});
    });
  }
  function finishEditing(){
    if(!anchor)return;
    settling=true;
    browsing=false;
    // On the contact step, only a user's next gesture or navigation releases
    // the position. Safari may restore a previous scroll well after blur.
    clearTimeout(expiry);
    if(anchor.step!=='decor-back')expiry=setTimeout(release,850);
    correct();
  }
  function resized(){
    const editing=builder.contains(document.activeElement)&&document.activeElement.matches(fields);
    const open=mobile.matches&&(editing||keyboardOpen)&&restingHeight-height()>90;
    builder.toggleAttribute('data-entry-keyboard',open);
    keyboardHeight=open?Math.min(keyboardHeight,height()):Infinity;
    if(keyboardOpen&&!open)finishEditing();
    if(open!==keyboardOpen)browsing=false;
    keyboardOpen=open;
    if(!open&&!editing)restingHeight=height();
    if(open)recordKeyboardView();
    else correct();
  }
  function start(field){
    browsing=false;
    if(field.matches(contacts))builder.toggleAttribute('data-contact-reading',true);
    remember(field);
  }
  document.addEventListener('pointerdown',event=>{
    if(!mobile.matches||!builder.contains(event.target)){release();return;}
    const field=event.target.closest('label')?.control||event.target;
    if(field.matches(fields)){
      if(!keyboardOpen)restingHeight=height();
      start(field);
    }else if(field.matches(contacts)){
      start(field);
    }else if(!event.target.closest('.back-contact-box')||field.closest('a,button')){
      release();
    }
  },true);
  builder.addEventListener('focusin',event=>{
    const field=event.target;
    if(!mobile.matches||!field.matches(fields+','+contacts)){release();return;}
    if(anchor?.field!==field){
      if(!keyboardOpen)restingHeight=height();
      start(field);
    }
  });
  function recordContact(field){
    if(!mobile.matches||settling||!field.matches(contacts))return;
    const top=visibleTop(field);
    if(top>=0&&top<height())remember(field);
    else if(browsing)release();
  }
  function recordKeyboardView(){
    // During dismissal Safari may expand the viewport before blurring the field.
    // Keep the last editing coordinate once that expansion has started.
    const field=document.activeElement;
    if(keyboardOpen&&height()<=keyboardHeight+2&&builder.contains(field)&&(!anchor||anchor.field===field)){
      recordContact(field);
    }
  }
  builder.addEventListener('input',event=>{
    browsing=false;
    if(event.target.id!=='ownerPhoneConfirmed')recordContact(event.target);
  });
  builder.addEventListener('change',event=>{
    if(!mobile.matches||event.target.id!=='ownerPhoneConfirmed')return;
    if(anchor?.field!==event.target)start(event.target);
    finishEditing();
  });
  builder.addEventListener('focusout',event=>{
    if(!event.target.matches(contacts)||anchor?.field!==event.target)return;
    browsing=false;
    if(event.relatedTarget&&event.relatedTarget!==document.body)return;
    // The native Done button need not generate Enter or a final viewport resize.
    finishEditing();
  });
  builder.addEventListener('keydown',event=>{
    if((!mobile.matches&&event.target.id!=='firstName')||!event.target.matches(fields))return;
    if(event.key!=='Enter'||event.isComposing||event.keyCode===229)return;
    event.preventDefault();
    event.target.blur();
  });
  function manualScroll(){
    release();
    browsing=true;
  }
  function scrolled(){
    if(settling){correct();return;}
    if(!builder.hasAttribute('data-contact-reading'))return;
    recordKeyboardView();
    if(!browsing)return;
    const box=builder.querySelector('.back-contact-box').getBoundingClientRect();
    const top=viewport?.offsetTop??0;
    if(box.bottom<=top||box.top>=top+height()){
      builder.removeAttribute('data-contact-reading');
      browsing=false;
    }
  }
  for(const type of ['touchmove','wheel']){
    document.addEventListener(type,manualScroll,{passive:true,capture:true});
  }
  document.body.addEventListener('scroll',scrolled,{passive:true});
  window.addEventListener('scroll',scrolled,{passive:true});
  viewport?.addEventListener('scroll',scrolled,{passive:true});
  document.addEventListener('keydown',event=>{
    if(event.key==='Tab'||(!event.target.matches?.('input,textarea,select')&&
      ['ArrowUp','ArrowDown','Home','End','PageUp','PageDown',' '].includes(event.key)))manualScroll();
  },true);
  document.addEventListener('touchstart',event=>{
    if(event.touches.length>1)manualScroll();
  },{passive:true});
  window.addEventListener('orientationchange',()=>{
    release();
    keyboardOpen=false;
    keyboardHeight=Infinity;
    builder.removeAttribute('data-entry-keyboard');
    builder.removeAttribute('data-contact-reading');
    restingHeight=height();
  });
  new MutationObserver(()=>{
    if(!builder.matches('.active[data-step="decor-back"]')){
      builder.removeAttribute('data-contact-reading');
      if(anchor?.step==='decor-back')release();
    }
  }).observe(builder,{attributes:true,attributeFilter:['class','data-step']});
  (viewport??window).addEventListener('resize',resized);
}
