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

style = """<style id="mobile-card-browsing">
.base-series-rail,.breed-column{display:contents}
@media(max-width:760px){
  #customize #breedLibrary,#customize .base-series-rail{
    display:flex;position:relative;width:100%;min-width:0;max-width:100%;box-sizing:border-box;
    overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;
    scroll-snap-type:x mandatory;align-items:flex-start;gap:10px;padding:0 0 6px;
  }
  #customize #breedLibrary>.breed-column,#customize .base-series-rail>.base-series{
    flex:0 0 calc(100% - 24px);min-width:0;box-sizing:border-box;scroll-snap-align:start;
  }
  #customize #breedLibrary>.breed-column{display:grid;gap:10px}
  #customize #breedLibrary>.breed-column:only-child{flex-basis:100%}
  #customize .base-series-head{flex-wrap:wrap}
}
</style>"""
assert source.count("</head>") == 1
page.write_text(source.replace("</head>", style + "</head>"))
