// Share one keyboard session across the fields so tapping the next field or the
// confirmation label never restores a field that the customer has already left.
function bindBuilderEntry(builder){
  if(builder.dataset.entryBound)return;
  builder.dataset.entryBound='1';
  const mobile=matchMedia('(max-width:760px)');
  const viewport=window.visualViewport;
  const fields='#firstName,#ownerName,#ownerPhone';
  const height=()=>viewport?.height??window.innerHeight;
  const visibleTop=field=>field.getBoundingClientRect().top-(viewport?.offsetTop??0);
  let restingHeight=height(), keyboardOpen=false, anchor=null, frame=0;

  function releaseAnchor(){
    anchor=null;
    cancelAnimationFrame(frame);
  }
  function remember(field){
    releaseAnchor();
    anchor={field,top:visibleTop(field),step:builder.dataset.step};
  }
  function resized(){
    const editing=builder.contains(document.activeElement)&&document.activeElement.matches(fields);
    const open=mobile.matches&&(editing||keyboardOpen)&&restingHeight-height()>90;
    builder.toggleAttribute('data-entry-keyboard',open);
    if(keyboardOpen&&!open&&anchor){
      frame=requestAnimationFrame(()=>{
        const saved=anchor;
        releaseAnchor();
        if(!saved||!mobile.matches||!builder.classList.contains('active')||builder.dataset.step!==saved.step)return;
        const delta=visibleTop(saved.field)-saved.top;
        if(Math.abs(delta)>1)window.scrollBy({top:delta,behavior:'instant'});
      });
    }
    keyboardOpen=open;
    if(!open&&!editing)restingHeight=height();
  }
  document.addEventListener('pointerdown',event=>{
    if(!mobile.matches||!builder.contains(event.target)){releaseAnchor();return;}
    const field=event.target.closest('label')?.control||event.target;
    if(field.matches(fields)){
      if(!keyboardOpen)restingHeight=height();
      remember(field);
    }else if(keyboardOpen&&field.id==='ownerPhoneConfirmed'){
      remember(field);
    }else{
      releaseAnchor();
    }
  },true);
  builder.addEventListener('focusin',event=>{
    if(!mobile.matches||!event.target.matches(fields))return;
    if(!keyboardOpen)restingHeight=height();
    if(anchor?.field!==event.target)remember(event.target);
  });
  builder.addEventListener('keydown',event=>{
    if((!mobile.matches&&event.target.id!=='firstName')||!event.target.matches(fields))return;
    if(event.key!=='Enter'||event.isComposing||event.keyCode===229)return;
    event.preventDefault();
    event.target.blur();
  });
  for(const type of ['touchmove','wheel']){
    document.addEventListener(type,releaseAnchor,{passive:true,capture:true});
  }
  window.addEventListener('orientationchange',()=>{
    releaseAnchor();
    keyboardOpen=false;
    builder.removeAttribute('data-entry-keyboard');
    restingHeight=height();
  });
  (viewport??window).addEventListener('resize',resized);
}
