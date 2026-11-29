"""Place the sample profile's next action after the document and compact mobile payment notes."""
from pathlib import Path

page = Path("index.html")
source = page.read_text()

def replace(old, new):
    global source
    assert source.count(old) == 1, old
    source = source.replace(old, new)

replace('id="tsunProfileGlass" hidden', 'id="tsunProfileGlass"')
start = source.index('  function setOverlay(show){')
end = source.index('  function paintScroll(){', start)
source = source[:start] + source[end:]
replace('    setOverlay(ready);\n', '')
replace('endWaveDrag();setOverlay(false);', 'endWaveDrag();')
replace('()=>{setOverlay(false);scrollToReader();}', 'scrollToReader')
replace('if(glass.hidden)return;', 'if(!profileLibraryReady)return;')
replace("  const glass=document.getElementById('tsunProfileGlass');\n", '')
replace(
    "    const readEnd=readStart+viewport;\n    story.style.height=(readStart-story.offsetTop+viewport*2+4)+'px';",
    """    const documentBottom=profile.getBoundingClientRect().bottom-gate.getBoundingClientRect().top+gate.scrollTop;
    const readEnd=Math.max(readStart+1,documentBottom-viewport+24);""",
)
replace('Math.min(position,metrics.readyAt)', 'position')

replace('</head>', """<style>
#tsunEnterGate .ts-profile-story{height:auto;overflow:visible}
#tsunProfileGlass{
  position:relative;inset:auto;animation:none;backdrop-filter:none;
  -webkit-backdrop-filter:none;background:#f5fbfb;padding:28px 16px;
}
@media(max-width:760px){
  #checkout .ts-policy-compact{padding:12px;font-size:12px}
  #checkout .ts-policy-compact p{margin:4px 0}
  #checkout .ts-policy-times{margin:6px 0;gap:8px}
  #checkout .ts-policy-times>div{
    background:none;padding:2px 0;display:block;
  }
  #checkout .ts-policy-times b{font-size:13px;margin-inline-start:4px}
  #checkout .ts-policy-times small{display:block}
  #checkout .ts-policy-compact .ts-policy-checkout-links{margin-top:5px}
}
</style></head>""")
page.write_text(source)
