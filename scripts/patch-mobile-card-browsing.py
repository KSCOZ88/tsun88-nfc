"""Let customers browse the actual breed and base cards by swiping on mobile."""
from pathlib import Path

page = Path("index.html")
source = page.read_text()

# Replace the six-at-a-time mobile pager with all matching, lazy-loaded cards.
start = source.index("let mobileBreedPage=0")
end = source.index("  if(breedRenderKeys.get(host)", start)
source = source[:start] + """function renderFaceOptions(){
  const host=document.getElementById('breedLibrary');
  if(!host) return;
  const filterKey=JSON.stringify([state.breedSearch,state.breedCategory]);
  const scrollPosition=host.dataset.filterKey===filterKey ? host.scrollLeft : 0;
  const renderKey=JSON.stringify([filterKey,state.selectedBreedKey,state.selectedBreedColor]);
""" + source[end:]
start = source.index("  const pageCount=", start)
end = source.index("  host.innerHTML=", start)
source = source[:start] + "  const shown=filtered;\n" + source[end:]
start = source.index("  let pager=document.getElementById('breedMobilePager')", start)
end = source.index("  breedRenderKeys.set", start)
source = source[:start] + """  host.dataset.filterKey=filterKey;
  host.scrollLeft=scrollPosition;
  const swipeTrack=host.previousElementSibling?.querySelector('.mobile-swipe-track');
  if(swipeTrack){
    swipeTrack.max=Math.max(0,host.children.length-1);
    swipeTrack.value=host.children[1] ? Math.round(host.scrollLeft/host.children[1].offsetLeft)||0 : 0;
  }
""" + source[end:]

# Group cards by the existing size categories, using the same markup on desktop.
start = source.index("  host.innerHTML=shown.length?shown.map(")
end = source.index("  host.querySelectorAll('[data-breed-card]')", start)
cards = source[start:end]
cards = cards.replace("host.innerHTML=shown.length?shown.map(b=>{", "const renderCard=b=>{")
cards = cards[:cards.index("  }).join('')")] + """  };
  const sizes=['small','medium','large'];
  const columns=sizes.map(size=>shown.filter(breed=>breed.size===size)).filter(group=>group.length);
  host.innerHTML=columns.length
    ? columns.map(group=>`<div class="breed-column">${group.map(renderCard).join('')}</div>`).join('')
    : '<div class="breed-empty">没有找到匹配的犬种，换个关键词试试。</div>';
"""
source = source[:start] + cards + source[end:]

start = source.index("  const frontDecorCount=state.decorItems.front.length;", source.index("function renderFrontSlotPage"))
end = source.index("  host.innerHTML=", start)
source = (source[:start] + source[end:]).replace("${frontDecorStatus}", "", 1)

# Keep the original tab buttons and variant handlers. On phones the seven
# collections share a native horizontal scroller, one vertical list per colour.
start = source.index("  const activateSeries=series=>{")
end = source.index("  panel.dataset.newBaseLibrary", start)
source = source[:start] + """  const panes=Array.from(panel.querySelectorAll('[data-base-series-pane]'));
  const tabs=Array.from(panel.querySelectorAll('[data-base-series-tab]'));
  const rail=document.createElement('div');
  rail.className='base-series-rail';
  panes[0].before(rail);
  rail.append(...panes);
  const mobile=matchMedia('(max-width:760px)');
  let current=seriesOrder.indexOf(initialSeries);

  function markCurrent(index){
    current=index;
    tabs.forEach((tab,i)=>{
      tab.classList.toggle('active',i===index);
      tab.setAttribute('aria-selected',String(i===index));
    });
  }
  function showCurrent(){
    panes.forEach((pane,i)=>{pane.hidden=!mobile.matches && i!==current;});
    if(mobile.matches && rail.clientWidth) rail.scrollLeft=panes[current].offsetLeft;
  }
  tabs.forEach((tab,index)=>tab.addEventListener('click',()=>{
    markCurrent(index);
    showCurrent();
  }));
  rail.addEventListener('scroll',()=>{
    if(!mobile.matches || !rail.clientWidth)return;
    const index=Math.min(panes.length-1,Math.round(rail.scrollLeft/panes[1].offsetLeft));
    if(Number.isInteger(index) && index>=0 && index!==current)markCurrent(index);
  },{passive:true});
  mobile.addEventListener('change',showCurrent);
  // A hidden step has no measurable width until the customer enters it.
  let previousWidth=0;
  new ResizeObserver(()=>{
    const width=rail.clientWidth;
    if(width!==previousWidth){
      previousWidth=width;
      if(width && mobile.matches)showCurrent();
    }
  }).observe(rail);
  markCurrent(current);
  showCurrent();
""" + source[end:]

# Align contact validation targets below the sticky preview and step bar.
for target in ("firstError", "input?"):
    call = target + ".scrollIntoView({behavior:'smooth',block:'center'});"
    updated = target + ".scrollIntoView({block:matchMedia('(max-width:760px)').matches?'start':'center'});"
    if target == "input?":
        call += "input?.focus({preventScroll:true});"
        updated = "(input?.closest('.phone-confirm-check')||input)?.scrollIntoView({block:matchMedia('(max-width:760px)').matches?'start':'center'});input?.focus({preventScroll:true});"
    assert source.count(call) == 1
    source = source.replace(call, updated)

swipe_hint = '<div class="mobile-swipe-hint"><button type="button" data-swipe-step="-1" aria-label="上一页">‹</button><span class="swipe-label"><span class="swipe-en">Swipe</span><span class="swipe-zh">左右滑動</span> <span aria-hidden="true">↔</span></span><button type="button" data-swipe-step="1" aria-label="下一页">›</button><div class="mobile-track-gesture"><input class="mobile-swipe-track" type="range" min="0" max="6" step="1" value="0" aria-label="左右滑動"></div></div>'
source = source.replace('<div class="breed-library" id="breedLibrary">', swipe_hint.replace('max="6"', 'max="2"') + '<div class="breed-library" id="breedLibrary">', 1)
source = source.replace("  panes[0].before(rail);", "  panes[0].insertAdjacentHTML('beforebegin', " + repr(swipe_hint) + ");\n  panes[0].before(rail);", 1)

# Reuse the book reader for the identity captured when a moving tag is tapped.
source = source.replace("return {start:startFlow,stop:stopFlow};", "return {start:startFlow,stop:stopFlow,openByBase:key=>openSelectedProfile(entries.findIndex(entry=>entry.key===key))};", 1)
source = source.replace("lastX:event.clientX,axis:null};", "lastX:event.clientX,axis:null,base:event.target.closest('.ts-wave-tag')?.dataset.tagBase};", 1)
source = source.replace("    if(waveGesture?.id===event.pointerId)endWaveDrag();", """    const gesture=waveGesture;
    if(gesture?.id!==event.pointerId)return;
    endWaveDrag();
    if(type==='pointerup' && !gesture.axis && gesture.base &&
       Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y)<8){
      ensureProfileLibrary();
      bookShelfFlow.openByBase(gesture.base);
    }""", 1)
source = source.replace("#tsunIntroScene .ts-wave-tag{pointer-events:none}", "#tsunIntroScene .ts-wave-tag{pointer-events:auto;cursor:pointer}", 1)

style = """<style id="mobile-card-browsing">
.base-series-rail,.breed-column{display:contents}
.mobile-swipe-hint{display:none}
@media(max-width:760px){
  #customize #breedLibrary,#customize .base-series-rail{
    display:flex;position:relative;width:100%;min-width:0;max-width:100%;box-sizing:border-box;
    overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;
    scroll-snap-type:x mandatory;align-items:flex-start;gap:10px;padding:0 0 6px;
  }
  #customize #breedLibrary>.breed-column,#customize .base-series-rail>.base-series{
    flex:0 0 calc(100% - 24px);min-width:0;box-sizing:border-box;scroll-snap-align:start;scroll-snap-stop:always;
  }
  #customize #breedLibrary>.breed-column{display:grid;gap:10px}
  #customize #breedLibrary>.breed-column:only-child{flex-basis:100%}
  #customize .base-series-head{flex-wrap:wrap}
  #customize .face-hint,#customize .base-series-tip{display:none}
  #customize .mobile-swipe-hint{
    display:grid;width:100%;box-sizing:border-box;grid-template-columns:44px 1fr 44px;align-items:center;gap:0 8px;padding:0 10px 3px;touch-action:pan-y pinch-zoom;user-select:none;
    border-radius:20px;background:#eaf5fb;
    margin:0 0 8px;font-size:13px;font-weight:700;color:#365f70;
  }
  #customize .mobile-swipe-hint button{
    min-width:44px;min-height:44px;border:0;background:transparent;
    color:inherit;font-size:24px;cursor:pointer;
  }
  #customize .mobile-swipe-hint .swipe-label{text-align:center}
  #customize .mobile-track-gesture{grid-column:1/-1;touch-action:none;cursor:ew-resize}
  #customize .mobile-swipe-track{pointer-events:none;display:block;
    grid-column:1/-1;appearance:none;-webkit-appearance:none;
    width:100%;height:26px;min-height:0;margin:0;padding:0;border:0;
    background:transparent;touch-action:none;cursor:ew-resize;
  }
  #customize .mobile-swipe-track::-webkit-slider-runnable-track{height:5px;border-radius:10px;background:#9dbfd0}
  #customize .mobile-swipe-track::-webkit-slider-thumb{
    appearance:none;-webkit-appearance:none;width:20px;height:20px;
    border:2px solid #fff;border-radius:50%;background:#365f70;margin-top:-7.5px;
  }
  #customize .mobile-swipe-track::-moz-range-track{height:5px;border-radius:10px;background:#9dbfd0}
  #customize .mobile-swipe-track::-moz-range-thumb{width:16px;height:16px;border:2px solid #fff;border-radius:50%;background:#365f70}
  html[lang="en"] .mobile-swipe-hint .swipe-zh,
  html[lang="zh-Hant"] .mobile-swipe-hint .swipe-en{display:none}
  #customize .mobile-swipe-hint:has(+ #breedLibrary>.breed-column:only-child){display:none}
  #customize :is(#ownerName,#ownerPhone,#ownerCountry,.phone-confirm-check,#ownerPhoneConfirmed){
    scroll-margin-top:calc(64px + var(--mobile-preview-height,178px) + var(--mobile-nav-height,44px) + 16px);
  }
}
</style>"""
assert source.count("</head>") == 1
script = """<script>
(() => {
  const mobile = matchMedia('(max-width:760px)');
  const positions = new WeakMap();
  document.addEventListener('input',event=>{
    const track=event.target;
    if(!track.matches('.mobile-swipe-track'))return;
    const rail=track.closest('.mobile-swipe-hint').nextElementSibling;
    const column=rail.children[Number(track.value)];
    if(column)rail.scrollTo({left:column.offsetLeft,behavior:'instant'});
  });
  function move(bar, step){
    const rail=bar.nextElementSibling;
    const width=rail.children[1]?.offsetLeft;
    if(!width)return;
    const index=Math.round(rail.scrollLeft/width)+step;
    const column=rail.children[index];
    if(column)rail.scrollTo({left:column.offsetLeft,behavior:'instant'});
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-swipe-step]');
    if(button)move(button.parentElement,Number(button.dataset.swipeStep));
  });
  let drag;
  document.addEventListener('pointerdown',event=>{
    const bar=event.target.closest('.mobile-swipe-hint');
    if(bar && event.isPrimary && event.button===0){
      if(event.target.matches('.mobile-track-gesture')){
        // Treat the track as a relative swipe surface, independent of thumb position.
        event.preventDefault();
        event.target.setPointerCapture(event.pointerId);
      }
      drag={bar,id:event.pointerId,x:event.clientX,y:event.clientY};
    }
  });
  document.addEventListener('pointercancel',event=>{
    if(drag?.id===event.pointerId)drag=null;
  });
  document.addEventListener('pointerup',event=>{
    if(drag?.id!==event.pointerId)return;
    const {bar,x,y}=drag;
    drag=null;
    const dx=event.clientX-x;
    if(Math.abs(dx)<18 || Math.abs(dx)<=Math.abs(event.clientY-y))return;
    move(bar,event.target.matches('.mobile-track-gesture') ? Math.sign(dx) : -Math.sign(dx));
    // A swipe starting on an arrow can also produce a compatibility click.
    const suppress=click=>{if(click.target.closest('.mobile-swipe-hint')===bar)click.stopImmediatePropagation();};
    document.addEventListener('click',suppress,true);
    setTimeout(()=>document.removeEventListener('click',suppress,true),0);
  });
  document.addEventListener('scroll', event => {
    const rail = event.target;
    if (!rail.matches?.('#breedLibrary,.base-series-rail') || !mobile.matches || !rail.clientWidth) return;
    const position = positions.get(rail) || {current:0};
    positions.set(rail, position);
    clearTimeout(position.settle);
    position.settle = setTimeout(() => {
        if (!mobile.matches || !rail.clientWidth) return;
        const columnWidth = rail.children[1]?.offsetLeft;
        const next = columnWidth ? Math.round(rail.scrollLeft / columnWidth) : 0;
        rail.previousElementSibling.querySelector('.mobile-swipe-track').value=next;
        if (next === position.current) return;
        position.current = next;
        const hint = rail.previousElementSibling;
        const dock = document.querySelector('#customize .mobile-builder-nav');
        const layout = getComputedStyle(dock.closest('#customize'));
        const stickyBottom = 68 + parseFloat(layout.getPropertyValue('--mobile-preview-height') || '178') + dock.offsetHeight;
        const gap = hint.getBoundingClientRect().top - Math.max(stickyBottom, dock.getBoundingClientRect().bottom);
        // If the first cards are already visible, leave the page in place.
        if (gap < 8) window.scrollBy({top: gap - 8, behavior:'instant'});
      }, 140);
  }, {capture:true,passive:true});
})();
</script>"""
page.write_text(source.replace("</head>", style + "</head>").replace("</body>", script + "</body>"))
