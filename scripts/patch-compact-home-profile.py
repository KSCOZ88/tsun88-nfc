"""Reduce homepage NFC spacing and collapse secondary demo details on phones."""
from pathlib import Path
import re

page = Path("index.html")
source = page.read_text()


def replace(old, new):
    global source
    assert source.count(old) == 1, old
    source = source.replace(old, new)


# Remove only the homepage colour collection shortcuts, including their title.
series_markup = re.search(r'^ +<h4 class="ts-book-series-title"[^\n]*<div class="ts-book-series"[^\n]*\n', source, re.M)
assert series_markup
replace(series_markup.group(), "")
replace("    const chips=document.getElementById('tsunBookSeriesButtons');\n", "")
groups = re.search(r"    const groups=\['green','grey','orange','pink','red','white','yellow'\].*?\n    \);\n", source, re.S)
assert groups
replace(groups.group(), "")
shortcuts = re.search(r"    const shortcuts=entries.slice\(0,groups.length\);\n    chips.innerHTML=[^\n]*\n", source)
assert shortcuts
replace(shortcuts.group(), "")
replace("    const chipButtons=[...chips.querySelectorAll('button')];\n", "")
replace("    shortcuts.forEach((item,index)=>TsunProfileTheme.apply(chipButtons[index],item.key));\n", "")
replace("      chipButtons.forEach((button,i)=>button.setAttribute('aria-pressed',String(shortcuts[i].series===item.series)));\n", "")
replace(
    """    chips.addEventListener('click',event=>{
      const button=event.target.closest('[data-book-index]');
      if(button&&chips.contains(button)){endHover(false);select(Number(button.dataset.bookIndex),true,true);}
    });
""", "",
)

# Keep the raised covers visible within the shorter rail.
replace("    const pathSlope=.13;", "    const pathSlope=.065;")
replace("</head>", """<style id="tsun-compact-home-nfc">
#tsunProfileLibrary{--book-rise:20px;margin-bottom:18px}
#tsunBookRail{padding-top:calc(46px + var(--book-track-rise)/2);padding-bottom:18px}
#tsunBookRail .is-bouncing{animation-name:tsunCompactBookBounce}
@keyframes tsunCompactBookBounce{0%,100%{transform:translateY(0)}35%{transform:translateY(-10px)}}
#tsunProfileLibrary .ts-book-navigation{margin-bottom:6px}
#tsunProfileLibrary .ts-book-hint{margin:8px 0 10px}
@media(max-width:760px){
  #tsunProfileReading{display:none}
}
</style></head>""")

# The public pet profile template and checkout dialog have their own markup.
# Move existing demo fields inside a native disclosure only on narrow screens.
replace(
    "    function showPetProfile(item){\n",
    """    const mobileReader=matchMedia('(max-width:760px)');
    const tableBody=birthRow.parentElement;
    const extraRows=[...tableBody.rows].slice(birthRow.rowIndex+1);
    const aboutSection=birthRow.closest('section');
    const extraSections=[...aboutSection.parentElement.children].slice(
      [...aboutSection.parentElement.children].indexOf(aboutSection)+1,
    );
    const more=document.createElement('details');
    more.id='tsunHomeProfileMore';
    more.innerHTML='<summary translate="no"><span class="details-en">Show more</span><span class="details-zh">展開更多</span></summary><div class="card details-card"><table class="info-table"><tbody></tbody></table></div>';
    aboutSection.after(more);
    const moreBody=more.querySelector('tbody');
    const syncReader=()=>{
      more.hidden=!mobileReader.matches;
      if(mobileReader.matches){
        moreBody.append(...extraRows);
        more.append(...extraSections);
      }else{
        tableBody.append(...extraRows);
        more.after(...extraSections);
        more.open=false;
      }
    };
    const syncReaderLanguage=()=>{
      more.dataset.locale=TsunI18n.locale;
    };
    mobileReader.addEventListener('change',syncReader);
    window.addEventListener('tsun-language-change',syncReaderLanguage);
    syncReader();
    syncReaderLanguage();
    const disclosureStyle=document.createElement('style');
    disclosureStyle.textContent=`
      #tsunHomeProfileMore{margin-top:12px}
      #tsunHomeProfileMore summary{min-height:44px;padding:10px 15px;border:1px solid #bddfeb;border-radius:12px;background:#edf6fa;color:#274f62;cursor:pointer;font-weight:700}
      #tsunHomeProfileMore .details-card{margin-top:10px}
      #tsunHomeProfileMore[data-locale=en] .details-zh,
      #tsunHomeProfileMore[data-locale=zh-Hant] .details-en{display:none}
    `;
    root.append(disclosureStyle);
    function showPetProfile(item){
      if(profile.dataset.demoKey!==item.key){more.open=false;profile.dataset.demoKey=item.key;}
""",
)
replace(
    "      const target=root.getElementById('emergency');",
    """      const target=root.getElementById('emergency');
      const more=target.closest('details');
      if(more)more.open=true;""",
)

page.write_text(source)
