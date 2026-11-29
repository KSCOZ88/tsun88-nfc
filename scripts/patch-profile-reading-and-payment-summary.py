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

replace(
    '<div class="ts-book-series" id="tsunBookSeriesButtons" role="group" aria-label="按系列选择档案">',
    '<h4 class="ts-book-series-title" id="tsunBookSeriesTitle" translate="no"><span class="ts-series-en">7 colour collections</span><span class="ts-series-zh">7 種配色色系</span></h4>'
    '<div class="ts-book-series" id="tsunBookSeriesButtons" role="group" aria-labelledby="tsunBookSeriesTitle">',
)

# Translate the opening as soon as its markup is parsed, before the rest of
# the document loads. Keep the original strings for in-session language changes.
replace('window.TsunI18n={t,english,traditional,setLocale,watch,', 'window.TsunI18n={t,english,traditional,setLocale,watch,prepare(root){walk(root);updateControls();},')
replace('<div id="tsunEnterGate" class="ts-journey"', '<div id="tsunEnterGate" class="ts-journey" data-initial-language')
opening_end = '  <div class="ts-journey-announcement" id="tsunJourneyAnnouncement" role="status" aria-live="polite"></div>\n</div>'
replace(opening_end, opening_end + """
<script>
{
  const opening = document.getElementById('tsunEnterGate');
  window.TsunI18n.prepare(opening);
  opening.removeAttribute('data-initial-language');
}
</script>""")

replace('</head>', """<style>
#tsunEnterGate[data-initial-language]{visibility:hidden}
.ts-book-series-title{margin:14px 0 6px;text-align:center;font-size:16px;color:#24495d}
html[lang="en"] .ts-series-zh,html[lang="zh-Hant"] .ts-series-en{display:none}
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
