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

swipe_hint = '<p class="mobile-swipe-hint"><span class="swipe-en">Swipe</span><span class="swipe-zh">左右滑動</span> <span aria-hidden="true">↔</span></p>'
source = source.replace('<div class="breed-library" id="breedLibrary">', swipe_hint + '<div class="breed-library" id="breedLibrary">', 1)
source = source.replace("  panes[0].before(rail);", "  panes[0].insertAdjacentHTML('beforebegin', " + repr(swipe_hint) + ");\n  panes[0].before(rail);", 1)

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
    display:flex;width:100%;box-sizing:border-box;justify-content:center;align-items:center;gap:8px;padding:8px 12px;
    border-radius:20px;background:#eaf5fb;
    margin:0 0 8px;font-size:13px;font-weight:700;color:#365f70;
  }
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
