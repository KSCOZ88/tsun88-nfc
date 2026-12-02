// Mobile browsers can pan the document to make room for the keyboard and leave
// the phone field behind the sticky preview when the keyboard closes.
function bindPhoneEntryPosition(input){
  const viewport=window.visualViewport;
  const mobile=matchMedia('(max-width:760px)');
  let edit=null;

  function remember(){
    if(edit||!viewport||!mobile.matches||viewport.scale!==1)return;
    edit={top:window.scrollY,width:window.innerWidth,
      height:Math.max(viewport.height,document.documentElement.clientHeight),smallest:viewport.height};
  }
  function cancel(){edit=null;}
  function resized(){
    const session=edit;
    if(!session)return;
    if(!mobile.matches||session.width!==window.innerWidth||viewport.scale!==1){cancel();return;}
    session.smallest=Math.min(session.smallest,viewport.height);
    // Ignore browser toolbar movements and intermediate keyboard animation frames.
    if(viewport.height-session.smallest<100||viewport.height<session.height-64)return;
    requestAnimationFrame(()=>{
      if(edit!==session)return;
      cancel();
      if(input.closest('.page.active')&&currentBuilderTab()==='decor-back'&&Math.abs(window.scrollY-session.top)>1)
        window.scrollTo({top:session.top,behavior:'instant'});
    });
  }
  input.addEventListener('pointerdown',remember);
  input.addEventListener('focus',remember);
  input.addEventListener('blur',()=>{
    if(edit&&edit.height-edit.smallest<100)cancel();
  });
  input.addEventListener('keydown',event=>{
    if(mobile.matches&&event.key==='Enter'&&!event.isComposing){
      event.preventDefault();
      input.blur();
    }
  });
  viewport?.addEventListener('resize',resized);
  // A swipe or an explicit move to another control takes precedence.
  document.addEventListener('touchmove',cancel,{passive:true});
  document.addEventListener('wheel',cancel,{passive:true});
  document.addEventListener('focusin',event=>{
    if(event.target!==input)cancel();
  });
  window.addEventListener('pagehide',cancel);
}
