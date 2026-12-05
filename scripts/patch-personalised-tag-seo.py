"""Add bilingual product copy and crawlable homepage metadata after assembly."""
from html import escape
import json
from pathlib import Path
import re


page = Path("index.html")
source = page.read_text(encoding="utf-8")


def replace(old, new):
    global source
    if source.count(old) != 1:
        raise SystemExit(f"Homepage copy anchor missing or ambiguous: {old[:100]}")
    source = source.replace(old, new, 1)


def bilingual(english, traditional):
    return (f'<span class="ts-start-en" lang="en">{english}</span>'
            f'<span class="ts-start-zh" lang="zh-Hant">{traditional}</span>')


metadata = {
    "en": {
        "title": "Custom 3D Printed Dog Tags with NFC | 8TSUN8",
        "description": "Design a custom 3D-printed dog tag with breed portraits, colours, a name, contact number and charms. NFC pet profile included. Delivery in Hong Kong.",
        "locale": "en_HK",
    },
    "zh-Hant": {
        "title": "3D 打印訂製狗牌｜自選頭像、配色與 NFC 檔案｜8TSUN8",
        "description": "為狗狗訂製專屬 3D 打印狗牌，自選犬種頭像、毛色、底板配色、名字、聯絡電話及正反面配飾。內置 NFC 連接寵物檔案，讓拾獲者更容易聯絡主人，提供香港配送。",
        "locale": "zh_HK",
    },
}
english = metadata["en"]
title = re.search(r"<title>[^<]*</title>", source)
if not title:
    raise SystemExit("Homepage title missing")
replace(title[0], f'<title translate="no">{escape(english["title"])}</title>')

# English is the existing default locale. Both the title and description are
# present in the response HTML; the language switch updates the same metadata.
head = f'''<meta name="description" content="{escape(english["description"], quote=True)}">
<link rel="canonical" href="https://www.8tsun8.com/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="8TSUN8">
<meta property="og:url" content="https://www.8tsun8.com/">
<meta property="og:title" content="{escape(english["title"], quote=True)}">
<meta property="og:description" content="{escape(english["description"], quote=True)}">
<meta property="og:locale" content="en_HK">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="{escape(english["title"], quote=True)}">
<meta name="twitter:description" content="{escape(english["description"], quote=True)}">
<script id="tsun-home-metadata" type="application/json">{json.dumps(metadata, ensure_ascii=False, separators=(",", ":"))}</script>
<script defer src="/assets/tsun-home-metadata.js?v=20261205-1"></script>
<style id="tsun-personalised-tag-copy">
#tsunEnterTitle>span{{font:inherit;letter-spacing:inherit;margin:0}}
.ts-tag-details{{padding:42px 24px 22px;background:#fbfcfd;text-align:center}}
.ts-tag-details h2{{max-width:840px;margin:0 auto 18px;color:#203f4d;font-size:clamp(24px,3vw,36px);line-height:1.3;letter-spacing:-.025em}}
.ts-tag-details p{{max-width:780px;margin:12px auto 0;color:#526f7d;font-size:16px;line-height:1.8}}
@media(max-width:700px){{.ts-tag-details{{padding:30px 20px 12px}}.ts-tag-details h2{{margin-bottom:14px}}.ts-tag-details p{{font-size:14px;line-height:1.8}}}}
</style>
'''
replace("</head>", head + "</head>")

heading = bilingual("3D-printed dog tags,<br>made personal.",
                    "3D 打印，<br>訂製牠的專屬狗牌。")
replace('<h1 id="tsunEnterTitle">DIY你的狗牌</h1>',
        '<h1 id="tsunEnterTitle" translate="no">' + heading + '</h1>')
replace('<p class="ts-journey-eyebrow">3D PRINTED · MADE FOR YOUR PET</p>',
        '<p class="ts-journey-eyebrow" translate="no">'
        + bilingual("3D PRINTED · MADE FOR YOUR PET", "3D 打印 · 為牠訂製") + '</p>')
replace('<p class="ts-journey-description">选一个颜色，写下它的名字。<br>一枚专属狗牌，一份随身宠物档案。</p>',
        '<p class="ts-journey-description" translate="no">' + bilingual(
            "Choose their portrait, colours and charms.<br>Add a name and number. NFC profile included.",
            "自選頭像、配色與配飾，加入名字和電話。<br>3D 打印製作，連接 NFC 寵物檔案。") + '</p>')

personalisation = bilingual(
    "Choose a breed portrait and coat colour, pick the tag colours, add a name and contact number, then make it your own with front and back charms.",
    "挑選犬種頭像與毛色，配搭底板顏色，加入名字、聯絡電話及正反面配飾，打造更像牠的狗牌。")
nfc = bilingual(
    "Each 3D-printed tag links to an NFC pet profile, giving someone who finds your dog an easy way to contact you.",
    "每枚狗牌以 3D 打印製作，內置 NFC 連接寵物檔案，讓拾獲者更容易聯絡你。")
details = ('  <section class="ts-tag-details" aria-labelledby="tsunTagDetailsTitle" translate="no">\n'
           '    <h2 id="tsunTagDetailsTitle">'
           + bilingual("Personalised, down to the details.", "每個細節，都有牠的個性。") + '</h2>\n'
           '    <p>' + personalisation + '</p>\n'
           '    <p>' + nfc + '</p>\n'
           '  </section>\n')
story_start = '  <section id="tsunProfileStory" class="ts-profile-story" aria-labelledby="tsunProfileHeading">'
replace(story_start, details + story_start)

# Natural scrolling lets visitors read the new section before the NFC demo.
# The explicit NFC navigation keeps its existing destination.
replace("""  gate.addEventListener('wheel',event=>{
    if(!event.ctrlKey&&event.deltaY>12&&gate.scrollTop<3&&opening.clientHeight<=gate.clientHeight+4&&!motion?.matches){event.preventDefault();scrollToProfile();}
  },{passive:false});
""", "")
replace("[profile,copy,opening,scene].forEach(el=>observer.observe(el));",
        "[profile,copy,opening,scene,gate.querySelector('.ts-tag-details')].forEach(el=>observer.observe(el));")

# Keep the underlying home panel consistent with the opening homepage. This
# only changes its marketing text, leaving navigation and the builder intact.
legacy_heading = '<div><div class="eyebrow">3D PRINTED · NFC</div><h1><span>DIY你的狗牌</span></h1>'
replace(legacy_heading, '<div><div class="eyebrow" translate="no">3D PRINTED · NFC</div>'
        '<h1 translate="no">' + heading + '</h1>')
replace('<p>狗狗不是宠物，是每天等你回家的家人。一个小小的身份牌，也许就在走散的时候，多一分被认出的机会。上传照片、输入名字和电话，就能快速预览你的专属狗牌。</p>',
        '<p translate="no">' + personalisation + ' ' + nfc + '</p>')

page.write_text(source, encoding="utf-8")
print("Updated bilingual 3D-printed dog tag copy and homepage metadata.")
