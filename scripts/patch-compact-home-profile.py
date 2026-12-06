"""Reduce homepage NFC spacing and collapse secondary demo details on phones."""
from html import escape, unescape
import json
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

# The opening CTA starts the name step even before the demo books load.
def start_button(button_id):
    return (f'<button id="{button_id}" class="ts-tag-start" type="button" translate="no">'
            '<span class="ts-start-en">Personalise your pet tag</span>'
            '<span class="ts-start-zh" lang="zh-Hant">自訂寵物名牌</span>'
            ' <span aria-hidden="true">→</span></button>')


hero_action = re.search(r'<button id="tsunScrollProfile".*?</button>', source)
assert hero_action
replace(hero_action.group(), start_button("tsunEnterBtn"))
splash = re.search(r'  <div class="ts-profile-glass" id="tsunProfileGlass">.*?\n  </div>', source, re.S)
assert splash
# Put help after the demo profile, inside the homepage's own scrolling region.
def bilingual(english, traditional):
    return (f'<span class="ts-start-en" lang="en">{english}</span>'
            f'<span class="ts-start-zh" lang="zh-Hant">{traditional}</span>')


def policy_link(path, english, traditional):
    return f'<a data-policy-link href="/{path}.html">{bilingual(english, traditional)}</a>'


def question(english, traditional, answer, translation):
    return (f'<details><summary>{bilingual(english, traditional)}</summary>'
            f'<p>{bilingual(answer, translation)}</p></details>')


questions = [
    ("How does the NFC tag work?",
     "NFC 狗牌如何使用？",
     "Simply tap the tag with a smartphone to open your pet’s digital profile. No app is required.",
     "用手機輕觸狗牌即可開啟寵物數位檔案，無需下載任何應用程式。"),
    ("Which phones are compatible?",
     "哪些手機可以使用？",
     "Most smartphones with NFC functionality currently on the market are compatible.<br>Just tap the tag with your phone — no app download is needed.",
     "目前市場上大部分具備 NFC 功能的智慧型手機都可以使用。<br>只需用手機輕觸狗牌即可開啟檔案，無需下載任何應用程式。"),
    ("Can I update the contact information later?",
     "之後可以更新聯絡資訊嗎？",
     "Yes. Contact us to update your details.<br>We also offer an update package for just +HK$10, which covers free profile updates for up to 2 years.",
     "可以。請聯絡我們協助更新資料。<br>我們也提供更新套餐，只需加 HK$10，即可在兩年內免費更新檔案內容。"),
    ("What is the size of the tag?",
     "狗牌的尺寸是多少？",
     "The tag measures 38 × 50 mm.",
     "尺寸為 38 × 50 毫米。"),
    ("Is this size too big for small dogs?",
     "這個尺寸對小型犬來說會不會太大？",
     "No. In fact, we recommend this size especially for small dogs.<br>If a small dog goes missing, a larger and more brightly coloured tag is much easier for people to notice and read from a distance. Based on our research and feedback, 38 × 50 mm is the most effective size for dogs of all breeds — it balances visibility and everyday comfort.",
     "不會。事實上，我們特別推薦小型犬使用這個尺寸。<br>如果小型犬走失，較大且顏色鮮豔的狗牌更容易被路人從遠處注意到並看清楚資訊。根據我們的調查與客戶回饋，38 × 50 毫米是適合各種體型犬隻最有效的尺寸，兼顧可見性與日常配戴舒適度。"),
    ("What material is it made of?",
     "材質是什麼？",
     "It is made from durable 3D-printed resin with an embedded NFC chip. The surface is smooth and water-resistant for daily use.",
     "採用耐用的 3D 打印樹脂製成，內嵌 NFC 晶片。表面光滑並具備防潑水特性，適合日常使用。"),
    ("How long does production and shipping take?",
     "生產與配送需要多久？",
     "After payment and order details are confirmed, production takes about 1–3 days. Hong Kong delivery takes another 1–3 days after dispatch. Please allow about one week in total.",
     "確認付款及訂單資料後，製作約需 1–3 天。寄出後，香港配送另需約 1–3 天，整體預計約一星期。"),
    ("Is the tag waterproof?",
     "狗牌防水嗎？",
     "The tag is water-resistant and suitable for daily outdoor activities and light rain. We recommend removing it for swimming or prolonged water exposure.",
     "狗牌具備防潑水設計，適合日常戶外活動及輕微雨水。建議游泳或長時間接觸水時取下。"),
    ("What if I need to change the design after ordering?",
     "下單後可以修改設計嗎？",
     "Please contact us as soon as possible. Once production begins, changes may no longer be possible.",
     "請盡快與我們聯絡。一旦開始生產，可能無法再進行修改。"),
    ("Can I request a custom design?",
     "可以私人訂製嗎？",
     "If your dog’s breed isn’t listed or you have another request, please get in touch early. You’ll find our email and WhatsApp under “Contact us” below.",
     "如果找不到你家狗狗的犬種，或有其他訂製需求，請盡早與我們聯絡。電郵和 WhatsApp 都在下方的「聯絡我們」。"),
]
story = [
    ("We love dogs deeply.", "我們很愛狗。"),
    ("We have experienced the worry of a dog going missing, and we have also seen lost dogs on the street. Those moments made us want to do something — even something small — to help.",
     "我們曾經歷過狗狗走失時的擔心，也曾經在街上見過走失的狗狗。那些時刻讓我們想做一點什麼，哪怕只是小小的一件事，去幫助牠們。"),
    ("So we created 8TSUN8.", "於是我們創立了 8TSUN8。"),
    ("We hope that every tag we make can give a dog a little more protection when it is outside, and give its owner a little more peace of mind.",
     "我們希望每一枚狗牌，都能在狗狗出門時為牠多添一份保護，也讓主人多一份安心。"),
    ("8TSUN8 is a Hong Kong brand built on care.", "8TSUN8 是一個以關懷為核心的香港品牌。"),
    ("Every tag carries the same gentle wish: a little magic, a way home.",
     "每一枚狗牌，都承載著同一個溫柔的心願：a little magic, a way home。"),
]
old_footer = re.search(r'<footer class="footer ts-policy-footer">.*?</footer>', source, re.S)
assert old_footer
credits = re.search(r'<details class="tsun-sound-credits">.*?</details>', old_footer[0], re.S)
assert credits
footer = (
    '<footer class="ts-home-help"><div class="ts-help-grid" translate="no"><details>'
    '<summary><h2>' + bilingual('About Us', '關於 8TSUN8') + '</h2></summary>'
    + ''.join('<p>' + bilingual(*pair) + '</p>' for pair in story)
    + '</details><details><summary><h2>' + bilingual('Frequently Asked Questions', '常見問題') + '</h2></summary>'
    + ''.join(question(*item) for item in questions)
    + '</details><details class="ts-help-contact"><summary><h2>'
    + bilingual('Contact us', '聯絡我們') + '</h2></summary><p>'
    + bilingual('Email', '電郵') + ' <a href="mailto:tsunlab888@gmail.com">tsunlab888@gmail.com</a></p><p>'
    + 'WhatsApp <a href="https://wa.me/85295189171">+852 9518 9171</a></p></details></div>'
    + '<nav class="ts-help-legal" translate="no">'
    + policy_link('shipping', 'Shipping', '配送政策')
    + policy_link('returns', 'Refunds & cancellations', '退款與取消')
    + policy_link('privacy', 'Privacy', '私隱政策')
    + policy_link('terms', 'Terms', '服務條款') + '</nav>'
    + credits[0]
    + '<p class="ts-help-brand" translate="no">8TSUN8</p></footer>'
)
replace(old_footer[0], footer)
replace(splash.group(), footer)
# Use the same source key in the mobile toggle and both locale dictionaries.
replace("expanded?'收起预览':'放大预览'", "expanded?'缩小预览':'放大预览'")
replace('"收起预览":"收起預覽"', '"缩小预览":"縮小預覽"')
replace('"收起预览":"Minimise"', '"缩小预览":"Minimise"')
for obsolete in ("document.getElementById('tsunScrollProfileText').textContent=",
                 "document.getElementById('tsunScrollProfile').setAttribute(",
                 "document.getElementById('tsunScrollProfile').addEventListener(",
                 "document.getElementById('tsunReviewProfile').addEventListener("):
    line, = (line for line in source.splitlines(True) if line.lstrip().startswith(obsolete))
    replace(line, "")
replace("  startButton.addEventListener('click',()=>{\n    if(!profileLibraryReady)return;",
        "  function startPersonalisation(){")
replace("""    requestAnimationFrame(()=>document.getElementById('firstName')?.focus({preventScroll:true}));
  });""", """    requestAnimationFrame(()=>document.getElementById('firstName')?.focus({preventScroll:true}));
  }
  startButton.addEventListener('click',startPersonalisation);""")

# Reserve room for the complete tag artwork above and below the mobile copy.
replace(
    """    const width=scene.clientWidth;
    const cardWidth=width<=700?clamp(width*.34,116,150):clamp(width*.14,170,225);
    const cardHeight=cardWidth*399/350;
    const waveRange=clamp(width*.052,48,100);
    const header=width<=700?66:78,footer=width<=700?55:50,copyOffset=width<=700?12.5:14;
    // Keep large tags even in short windows; give the opening enough height
    // instead of shrinking the artwork each time the wave amplitude increases.
    const minHeight=Math.ceil(copy.getBoundingClientRect().height+2*(cardHeight+waveRange+20+Math.max(header-copyOffset,footer+copyOffset)));
    if(opening.style.minHeight!==minHeight+'px')opening.style.minHeight=minHeight+'px';
    const height=scene.clientHeight;
    const sceneBox=scene.getBoundingClientRect(),copyBox=copy.getBoundingClientRect();
    const topSpace=Math.max(70,copyBox.top-sceneBox.top-10);
    const bottomStart=Math.min(height-70,copyBox.bottom-sceneBox.top+10);
    const bottomSpace=height-bottomStart;""",
    """    const width=scene.clientWidth;
    const compact=window.matchMedia('(max-width:760px)').matches;
    const aspect=399/350,edge=8;
    let cardWidth=compact?Math.min(150,(width-36)/3):clamp(width*.14,170,225);
    let cardHeight=cardWidth*aspect,waveRange=clamp(width*.052,48,100);
    const header=width<=700?66:78;
    if(compact){
      opening.style.removeProperty('min-height');
      const view=window.visualViewport;
      if(view&&view.scale===1){
        opening.style.setProperty('--ts-home-visible-height',Math.floor(view.height)+'px');
      }
    }else{
      const footer=50,copyOffset=14;
      const minHeight=Math.ceil(copy.getBoundingClientRect().height+
        2*(cardHeight+waveRange+20+Math.max(header-copyOffset,footer+copyOffset)));
      if(opening.style.minHeight!==minHeight+'px')opening.style.minHeight=minHeight+'px';
    }
    const height=scene.clientHeight;
    const sceneBox=scene.getBoundingClientRect(),copyBox=copy.getBoundingClientRect();
    const topSpace=compact?Math.max(edge,copyBox.top-sceneBox.top-12):
      Math.max(70,copyBox.top-sceneBox.top-10);
    const bottomStart=compact?Math.min(height-edge,copyBox.bottom-sceneBox.top+12):
      Math.min(height-70,copyBox.bottom-sceneBox.top+10);
    if(compact){
      const laneHeight=Math.max(0,Math.min(topSpace,height-bottomStart)-edge);
      waveRange=Math.min(28,laneHeight*.17);
      cardHeight=Math.min(cardHeight,laneHeight-waveRange);
      cardWidth=cardHeight/aspect;
    }""",
)
replace("    const half=cardHeight/2,edge=8;\n", "")
replace("readyAt:readEnd,width,sceneHeight:height,cardWidth,cardHeight,",
        "readyAt:readEnd,width,sceneHeight:height,cardWidth,cardHeight,compact,")
replace("    if(!width||!h)return;",
        """    if(!width||!h||!w){
      for(const pool of wavePools)for(const slot of pool)slot.el.hidden=true;
      return;
    }""")
replace("        const y=min+progress*(max-min)-ch/2;",
        "        const y=min+(metrics.compact?clamp(progress,0,1):progress)*(max-min)-ch/2;")

# On phones keep three complete tags in each row, including while cycling designs.
replace("    const count=Math.ceil((width+w+48)/step)+1;",
        "    const count=metrics.compact?3:Math.ceil((width+w+48)/step)+1;")
replace("      const first=Math.floor((overflow-w-24-offset)/step);",
        """      const first=metrics.compact
        ?3+Math.floor(elapsed/6)*row.direction-Math.round(waveDragOffsets[lane]/step)
        :Math.floor((overflow-w-24-offset)/step);""")
replace("        const order=first+i,x=order*step+offset-overflow;",
        """        const order=first+i;
        const x=metrics.compact?(i+.5)*width/count-w/2:order*step+offset-overflow;""")
replace("        const progress=(referenceY(row,(x+w/2)/width)-row.min)/(row.max-row.min);",
        """        const progress=metrics.compact
          ?.5+.4*Math.sin(i*1.6+lane+elapsed*.8)
          :(referenceY(row,(x+w/2)/width)-row.min)/(row.max-row.min);""")
replace("  window.addEventListener('resize',layout,{passive:true});",
        """  window.addEventListener('resize',layout,{passive:true});
  window.visualViewport?.addEventListener('resize',layout,{passive:true});""")

replace("</head>", """<style>
.ts-tag-start{display:inline-flex;align-items:center;justify-content:center;gap:12px;
  max-width:100%;min-height:46px;padding:11px 22px;border:1px solid #abd2e2;border-radius:30px;
  background:#bfe4f3;color:#244d5e;font:inherit;font-size:15px;font-weight:750;cursor:pointer}
.ts-tag-start:hover{background:#addbed}
.ts-tag-start:focus-visible{outline:3px solid #397b95;outline-offset:3px}
.ts-journey-copy .ts-tag-start{margin-top:9px;pointer-events:auto}
@media(max-width:760px){
  .ts-journey-opening{min-height:0;height:min(100svh,var(--ts-home-visible-height,100svh))}
  .ts-journey-copy{margin-block:0}
  .ts-journey-eyebrow{margin-bottom:8px}
  .ts-journey-description{margin-top:10px;line-height:1.55}
  #tsunIntroScene.ts-journey-wave{bottom:max(55px,calc(env(safe-area-inset-bottom) + 40px));mask-image:none;-webkit-mask-image:none}
}
@media(max-width:760px) and (max-height:490px){
  .ts-journey-copy{margin-top:8px}
  #tsunEnterGate #tsunEnterTitle{font-size:clamp(24px,5.5vw,36px)!important;line-height:1.08;max-width:100%}
  .ts-journey-eyebrow{margin-bottom:5px}
  #tsunEnterGate .ts-journey-description{margin-top:6px;line-height:1.4}
  .ts-journey-copy .ts-tag-start{margin-top:6px}
}
.ts-help-contact{min-width:0}
.ts-help-contact p a{display:inline-block;margin-inline-start:5px;padding:3px 0}
.ts-help-contact a{width:fit-content;overflow-wrap:anywhere}
body.tsun-builder-actions-open footer.ts-home-help{padding-bottom:calc(var(--tsun-mobile-action-height,72px) + 18px)}
.ts-help-notes{max-width:1100px;margin:14px auto 0}
footer.ts-home-help{background:#eff5f5;color:#23414c;border-top:1px solid #d2e1e4;text-align:left;padding:38px max(5vw,18px) 18px}
.ts-help-grid,.ts-help-legal{max-width:1100px;margin:auto}
.ts-help-grid{display:grid;grid-template-columns:1fr 1.35fr 1fr;gap:clamp(24px,4vw,68px)}
.ts-help-grid>details{min-width:0;align-self:start}
.ts-home-help h2{font-size:19px;line-height:1.3;margin:0;color:#203f4d}
.ts-home-help p{font-size:14px;line-height:1.55;color:#455f69;margin:0}
.ts-home-help details{border-bottom:1px solid #cbdcdf}
.ts-home-help summary{cursor:pointer;font-size:14px;font-weight:650;display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;padding:7px 0;list-style:none}
.ts-home-help summary::-webkit-details-marker{display:none}
.ts-home-help summary::after{content:'+';font-size:18px}.ts-home-help details[open]>summary::after{content:'−'}
.ts-home-help details p{padding:0 16px 14px 0}
.ts-home-help a{color:#245969;text-underline-offset:3px;font-size:14px}
.ts-help-legal{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;border-top:1px solid #cbdcdf;margin-top:12px;padding-top:8px}
.ts-help-legal a{font-size:12px;padding:4px 0}
.ts-home-help>.tsun-sound-credits{max-width:1100px;margin:0 auto;border:0}
.ts-home-help>.tsun-sound-credits>summary{margin:0;font-size:12px}
.ts-home-help .ts-help-brand{max-width:1100px;margin:8px auto 0;font-size:12px}
.ts-home-help :is(a,summary):focus-visible{outline:2px solid #32788a;outline-offset:3px}
@media(max-width:760px){footer.ts-home-help{padding:24px 18px max(18px,env(safe-area-inset-bottom))}.ts-help-grid{grid-template-columns:1fr;gap:0}.ts-help-legal{gap:4px 10px}}
html:not(:lang(zh)) .ts-start-zh,html:lang(zh) .ts-start-en{display:none}
</style></head>""")

# Integrate the original translated name form into the builder's step navigation.
name_page = re.search(r'<section id="name" class="page"><div class="name-card"><h2>(.*?)</h2>(.*?)<div class="action-row">.*?</section>', source, re.S)
assert name_page
# Retain the existing bilingual length limit, without the surrounding explanation.
name_fields = re.sub(r'<p>.*?(<strong>.*?</strong>).*?</p>', r'<p>\1</p>', name_page[2], count=1)
name_panel = ('<div class="panel active" id="panel-name"><h3>' + name_page[1]
              + '</h3>' + name_fields + '</div>')
replace(name_page[0], '')
replace('<div class="panel" id="panel-base">', name_panel + '\n      <div class="panel" id="panel-base">')
replace('<div class="panel active" id="panel-face">', '<div class="panel" id="panel-face">')
tabs = re.search(r'<div class="tabs"><button class="tab active" data-tab="face".*?</div>', source)
assert tabs
renumbered = re.sub(r'(data-step-number=")([1-4])("><span class="builder-step-number" aria-hidden="true">)\2',
                    lambda m: f'{m[1]}{int(m[2])+1}{m[3]}{int(m[2])+1}', tabs[0])
replace(tabs[0], renumbered.replace('<div class="tabs"><button class="tab active"',
    '<div class="tabs"><button class="tab active" data-tab="name" data-step-number="1">'
    '<span class="builder-step-number" aria-hidden="true">1</span><span>宠物名字</span></button><button class="tab"'))
replace("const CUSTOMIZE_STEPS=['face'", "const CUSTOMIZE_STEPS=['name','face'")
replace("  if(id==='info'){", """  if(id==='name'){id='customize';setCustomizeStep('name');}
  if(id==='info'){""")
replace("resetEmptyDecorAdvanceAcknowledgement();setCustomizeStep('face');}go(b.dataset.go)",
        "resetEmptyDecorAdvanceAcknowledgement();setCustomizeStep('name');}go(b.dataset.go)")
replace("tab.dataset.tab==='face'", "tab.dataset.tab==='name'")
replace("panel.id==='panel-face'", "panel.id==='panel-name'")
replace("  updateCustomizeNav();renderAll();\n}", """  if(step==='name'){
    const input=document.getElementById('firstName');
    input.value=state.petName;
    input.removeAttribute('aria-invalid');
    document.getElementById('petNameError').hidden=true;
  }
  updateCustomizeNav();renderAll();
}""")
replace("  commitCurrentDesign();const index=CUSTOMIZE_STEPS.indexOf(currentBuilderTab());\n  if(index<=0){go('name');return;}",
        """  const index=CUSTOMIZE_STEPS.indexOf(currentBuilderTab());
  if(index<=0){go('home');return;}
  commitCurrentDesign();""")
# Native mobile keyboards can supply unfinished syllables during Chinese composition.
old_input, = (line for line in source.splitlines() if line.startswith('  if(firstName&&!firstName.dataset.bound)'))
replace(old_input, """  if(firstName&&!firstName.dataset.bound){
    firstName.dataset.bound='1';
    firstName.value=state.petName;
    const syncName=()=>{
      const clean=normalizePetName(firstName.value);
      if(clean!==firstName.value)firstName.value=clean;
      state.petName=clean;
      firstName.removeAttribute('aria-invalid');
      document.getElementById('petNameError').hidden=true;
      renderAll();
    };
    firstName.addEventListener('compositionend',syncName);
    firstName.addEventListener('input',event=>{if(!event.isComposing)syncName();});
  }""")
old_continue, = (line for line in source.splitlines() if line.startswith("  const continueName=document.getElementById('continueName');"))
replace(old_continue, "")
replace("function showCustomizeStep(step){", """function nameStepComplete(){
  if(currentBuilderTab()!=='name'||state.petName.trim())return true;
  const input=document.getElementById('firstName');
  input.setAttribute('aria-invalid','true');
  input.focus();
  document.getElementById('petNameError').hidden=false;
  return false;
}
function showCustomizeStep(step){""")
replace("if(target===currentBuilderTab())return;", "if(target===currentBuilderTab()||!nameStepComplete())return;")
replace("  const step=currentBuilderTab();\n  if(step==='decor-back'", "  const step=currentBuilderTab();\n  if(!nameStepComplete())return;\n  if(step==='decor-back'")
replace("    requestAnimationFrame(()=>document.getElementById('firstName')?.focus({preventScroll:true}));",
        "    document.querySelector('#panel-name h3').focus({preventScroll:true});")
replace('id="panel-name"><h3>', 'id="panel-name"><h3 tabindex="-1">')
replace("  const labels = chinese\n   ? ['狗狗頭像', '底板配色', '正面裝飾', '背面裝飾']\n   : ['Dog portrait', 'Tag colours', 'Front charms', 'Back charms'];",
        """  const labels = chinese
   ? ['寵物名字', '狗狗頭像', '底板配色', '正面裝飾', '背面裝飾']
   : ['Pet name', 'Dog portrait', 'Tag colours', 'Front charms', 'Back charms'];""")
replace(" + '/4 · ' + labels[index]", " + '/' + labels.length + ' · ' + labels[index]")
replace('const hasFilters = index < 2;', "const hasFilters = ['face','base'].includes(active.dataset.tab);")
replace('</head>', """<style>
#customize .tabs{grid-template-columns:repeat(5,minmax(0,1fr))!important}
#panel-name h3{line-height:1.22;margin:0 0 12px}
#panel-name h3:focus{outline:none}
#builderPreview[data-awaiting-portrait] :is(.board-dog,.board-dog-placeholder){visibility:hidden!important}
#panel-name p{color:#506b79;line-height:1.5;margin:0 0 16px}
#petNameError{color:#973a39;font-size:14px;margin-top:6px}
#panel-name input{font-size:16px}
#panel-name input[aria-invalid=true]{border-color:#a43d3d}
</style></head>""")

replace('<input id="firstName"', '<input id="firstName" aria-describedby="petNameError"')
replace(re.search(r'<small\b[^>]*>.*?</small>', name_page[2])[0],
        '<span hidden id="petNameError" role="alert">宠物名字是必填项，填写后才能进入下一页。</span>')
replace("  const name=side==='back'?(state.ownerName||'').trim():(state.petName||'Lucky');",
        """  const name=side==='back'?(state.ownerName||'').trim():
    (el.id==='builderPreview'?state.petName:(state.petName||'Lucky'));""")
replace("    renderBoard(el,side);\n    // A different portrait",
        "    renderBoard(el,side,el.id==='builderPreview' && side==='front'?name:undefined);\n    // A different portrait")
# The starting portrait is a suggestion. Show it after a breed/coat click or
# after the customer proceeds past the portrait choices using the suggested dog.
replace("const INITIAL_CUSTOMIZATION_STATE=JSON.stringify(state);",
        "let portraitChosen=false;\nconst INITIAL_CUSTOMIZATION_STATE=JSON.stringify(state);")
replace("function resetHomeCustomization(){", "function resetHomeCustomization(){\n  portraitChosen=false;")
replace("    state.selectedBreedKey=b.key;", "    portraitChosen=true;\n    state.selectedBreedKey=b.key;")
replace("const [key,color]=btn.dataset.breedColor.split('|');state.selectedBreedKey=key;",
        "const [key,color]=btn.dataset.breedColor.split('|');portraitChosen=true;state.selectedBreedKey=key;")
replace("  const index=CUSTOMIZE_STEPS.indexOf(step);if(index<0)return;",
        """  const index=CUSTOMIZE_STEPS.indexOf(step);if(index<0)return;
  if(index>CUSTOMIZE_STEPS.indexOf('face'))portraitChosen=true;""")
replace("  drawVisible('builderPreview',builderSide);",
        """  const board=document.getElementById('builderPreview');
  board.toggleAttribute('data-awaiting-portrait',!portraitChosen);
  drawVisible('builderPreview',builderSide);""")
# Keep the short name step in document flow, including while a software keyboard is open.
replace('function updateCustomizeNav(){', """function updateCustomizeNav(){
  document.getElementById('customize').dataset.step=currentBuilderTab();""")
replace("  setCustomizeStep(step);go('customize');scrollCustomizePanelToTop(step);",
        """  setCustomizeStep(step);go('customize');
  if(step!=='name')scrollCustomizePanelToTop(step);""")
replace("#panel-name input{font-size:16px}", """#panel-name input{font-size:16px}
@media(max-width:760px){
  #customize.active[data-step="name"]{min-height:calc(100svh - 64px);padding-bottom:20px}
  #customize[data-step="name"] .preview-stack,
  #customize[data-step="name"] .controls>.mobile-builder-nav{position:static!important}
  #customize.active[data-step="name"] .controls>.action-row{
    position:static;margin:12px 0 0;padding:0;border:0;box-shadow:none
  }
  body:has(#customize.active[data-step="name"]) #tsunMusicBtn{
    position:absolute!important;top:10px;left:52%!important;bottom:auto!important;box-shadow:none!important}
  #customize[data-step="name"] .field{scroll-margin-block:12px}
  #customize[data-step="name"] #decorScene video{display:none}
  #customize[data-step="name"] #builderPreview{position:relative;z-index:1}
}""")
replace('id="firstName" aria-describedby=', 'id="firstName" enterkeyhint="done" aria-describedby=')
replace("    firstName.addEventListener('compositionend',syncName);", """    firstName.addEventListener('keydown',event=>{
      if(event.key==='Enter'&&!event.isComposing&&event.keyCode!==229){
        event.preventDefault();firstName.blur();
      }
    });
    // iOS can preserve the scrolled-down writing position as the keyboard retracts.
    const viewport=window.visualViewport;
    const builder=document.getElementById('customize');
    let entryView=null;
    function restoreWritingPosition(){
      if(!entryView)return;
      if(!builder.classList.contains('active')||currentBuilderTab()!=='name'){entryView=null;return;}
      const height=viewport?.height??window.innerHeight;
      if(height<entryView.height-72){entryView.keyboard=true;return;}
      if(document.activeElement===firstName&&!entryView.keyboard)return;
      const top=entryView.top;
      entryView=null;
      if(window.scrollY>top+1)window.scrollTo({top,behavior:'instant'});
    }
    firstName.addEventListener('focus',()=>{
      if(matchMedia('(max-width:760px)').matches)
        entryView={height:viewport?.height??window.innerHeight,top:window.scrollY,keyboard:false};
    });
    firstName.addEventListener('blur',()=>requestAnimationFrame(restoreWritingPosition));
    viewport?.addEventListener('resize',restoreWritingPosition);
    firstName.addEventListener('compositionend',syncName);""")
replace("  if(!text||!textPath)return;\n  const existing=bandNameJobs.get(svg);",
        "  if(!text||!textPath?.textContent)return;\n  const existing=bandNameJobs.get(svg);")
# A keystroke changes only the lettering. Keep the already decoded plate and portrait on screen.
replace("      document.getElementById('petNameError').hidden=true;\n      renderAll();",
        """      document.getElementById('petNameError').hidden=true;
      renderVisibleBoard(document.getElementById('builderPreview'),'front');""")
replace("function renderBoard(el,side,displayName,nameMode='front'){",
        "function renderBoard(el,side,displayName,nameMode='front',nameOnly=false){")
svg_line, = (line for line in source.splitlines() if line.startswith('    el.innerHTML=`<img class="board-bg" src="${boardFrontSrc()}"'))
svg_markup = svg_line[svg_line.index('<svg '):svg_line.index('</svg>')+6]
replace(svg_line+"\n    renderDecor(el.querySelector('.decor-layer'),'front');\n    fitPetPortrait(el.querySelector('.board-dog'));",
        '    const nameMarkup=`' + svg_markup + '`;\n' + """    if(nameOnly){
      el.querySelector('.board-name-svg').outerHTML=nameMarkup;
    }else{
      el.innerHTML=`<img class="board-bg" src="${boardFrontSrc()}">${dogLayer}${nameMarkup}<div class="decor-layer"></div>`;
      renderDecor(el.querySelector('.decor-layer'),'front');
      fitPetPortrait(el.querySelector('.board-dog'));
    }""")
replace("  const layoutKey=home?el.id:JSON.stringify([nameKey,side==='front'?[",
        """  const editingName=el.id==='builderPreview'&&side==='front'&&currentBuilderTab()==='name';
  const layoutKey=home?el.id:JSON.stringify([editingName?state.baseVariant:nameKey,side==='front'?[""")
replace("  }else if(!home){\n    if(previous.decorKey", """  }else if(!home){
    if(editingName&&previous.nameKey!==nameKey)renderBoard(el,side,name,'front',true);
    if(previous.decorKey""")
replace("#builderPreview[data-awaiting-portrait] :is(.board-dog,.board-dog-placeholder){visibility:hidden!important}",
        "#customize #builderPreview[data-awaiting-portrait] :is(.board-dog,.board-dog-placeholder,.tsun-gaze-canvas){visibility:hidden!important}")

page.write_text(source)

# Standalone customer pages use the same markup and language styles as the shop.
help_css = source[source.index('.ts-help-contact{'):source.index('</style>', source.index('.ts-help-contact{'))]

# Public profiles select their language with the HTML lang attribute, without the shop's translator.
locale_data = json.loads(re.search(r'<script type="application/json" id="tsun-locale-data">(.*?)</script>', source, re.S)[1])


def profile_credit_text(match):
    raw = match[0]
    key = unescape(raw.strip())
    if key == '：':
        return bilingual(': ', '：')
    if key not in locale_data['en']:
        return raw
    english = 'Audio credits' if key == '声音素材与署名' else locale_data['en'][key]
    return raw.replace(raw.strip(), bilingual(escape(english), escape(locale_data['zh'].get(key, key))))


profile_credits = re.sub(r'(?<=>)[^<>]+(?=<)', profile_credit_text, credits[0])
profile_footer = footer.replace(credits[0], profile_credits)
for slug in ('shipping', 'returns', 'contact', 'privacy', 'terms', 'lucky88'):
    path = Path(slug + '.html')
    document = path.read_text()
    if slug == 'lucky88':
        # An embedded profile belongs to a host page that already has its own footer.
        document = document.replace('</body>', profile_footer + '<script>if (window.self !== window.top) document.currentScript.previousElementSibling.hidden = true;</script></body>')
    else:
        document, count = re.subn(r'<footer>.*?</footer>', lambda _: footer, document, flags=re.S)
        assert count == 1
    if slug == 'shipping':
        document = document.replace('These are separate stages.', 'Please allow about one week in total.').replace('製作與配送時間須分開計算。', '整體預計約一星期。')
    if slug == 'contact':
        for column, heading in enumerate(('About 8TSUN8', '關於 8TSUN8')):
            document, count = re.subn(f'(<h2>{heading}</h2>)<p>.*?</p>(?=</section>)',
                lambda m: m[1] + ''.join('<p>' + pair[column] + '</p>' for pair in story), document, flags=re.S)
            assert count == 1
    path.write_text(document.replace('</head>', '<style>' + help_css + '</style></head>'))
