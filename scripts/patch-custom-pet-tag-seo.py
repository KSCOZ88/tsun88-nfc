"""Describe custom pet tags in metadata and append copy below the home footer."""
from html import escape
import json
from pathlib import Path
import re


page = Path("index.html")
source = page.read_text(encoding="utf-8")
original_body = source[source.index("<body"):]


def replace(old, new):
    global source
    if source.count(old) != 1:
        raise SystemExit(f"Custom pet tag SEO anchor missing or ambiguous: {old[:100]}")
    source = source.replace(old, new, 1)


def bilingual(english, traditional):
    return (f'<span class="ts-start-en" lang="en">{english}</span>'
            f'<span class="ts-start-zh" lang="zh-Hant">{traditional}</span>')


metadata = {
    "en": {
        "title": "Custom Pet Tags & Personalised Dog Tags | 8TSUN8",
        "description": "Design a custom pet tag with your choice of breed portrait, colours, name, contact number and six included back charms. Personalised dog tags with an NFC pet profile.",
        "locale": "en_HK",
    },
    "zh-Hant": {
        "title": "訂製寵物名牌｜個性化狗牌與 NFC 檔案｜8TSUN8",
        "description": "為牠訂製專屬寵物名牌，自選犬種頭像、毛色、底板配色、名字、聯絡電話及六個已包括的背面配飾。結合 NFC 寵物檔案，讓拾獲者更容易聯絡你。",
        "locale": "zh_HK",
    },
}
english = metadata["en"]
title = re.search(r"<title>[^<]*</title>", source)
if not title:
    raise SystemExit("Homepage title missing")
replace(title[0], f'<title translate="no">{escape(english["title"])}</title>')

# Initial response metadata uses the storefront's existing English default.
# The browser title and metadata follow the current language without touching
# any of the page's existing headings, text or controls.
head = f'''<meta name="description" content="{escape(english["description"], quote=True)}">
<link rel="canonical" href="https://www.8tsun8.com/">
<link rel="icon" type="image/png" sizes="96x96" href="/assets/8tsun8-icon.png">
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
<script>const tsunHomeEntry = new URL(location.href);</script>
<script defer src="/assets/tsun-home-metadata.js?v=20261206-custom-pet-tags"></script>
<style id="tsun-custom-pet-tag-info-style">
#tsunCustomPetTagInfo{{padding:26px max(5vw,18px) 32px;border-top:1px solid #d2e1e4;background:#eff5f5;color:#23414c}}
#tsunCustomPetTagInfo .ts-custom-pet-tag-inner{{max-width:1100px;margin:0 auto}}
#tsunCustomPetTagInfo h2{{margin:0 0 12px;font-size:20px;line-height:1.4;font-weight:700;color:#203f4d}}
#tsunCustomPetTagInfo p{{max-width:880px;margin:10px 0 0;font-size:14px;line-height:1.75;color:#455f69}}
#tsunCustomPetTagInfo a{{align-items:center;min-height:44px;margin-top:10px;color:#26596b;font-weight:700;text-underline-offset:.22em}}
:where(#tsunCustomPetTagInfo) a{{display:inline-flex}}
#tsunCustomPetTagInfo a:focus-visible{{outline:2px solid #26596b;outline-offset:3px}}
@media(max-width:760px){{#tsunCustomPetTagInfo{{padding:24px 18px max(28px,env(safe-area-inset-bottom))}}#tsunCustomPetTagInfo h2{{font-size:19px}}}}
</style>
'''
replace("</head>", head + "</head>")

# This is the last visible content inside the homepage scroller, after the
# existing About/FAQ/Contact/policy footer. The builder footer is untouched.
bottom = ('  <section id="tsunCustomPetTagInfo" aria-labelledby="tsunCustomPetTagHeading" translate="no">\n'
          '    <div class="ts-custom-pet-tag-inner">\n'
          '      <h2 id="tsunCustomPetTagHeading">' + bilingual(
              "Custom pet tags, made personal.",
              "訂製寵物名牌，配搭牠的個性。") + '</h2>\n'
          '      <p>' + bilingual(
              "Create a personalised pet tag that feels like them. Choose from our breed portraits and coat colours, pick a tag colour combination, and add their name and your contact number. Choose the style of each of the six included charms on the back.",
              "從現有犬種頭像和毛色中挑選，配搭底板顏色，加入牠的名字與你的聯絡電話，再為背面六個隨牌附送的配飾選擇款式，設計一枚有牠個性的寵物名牌。") + '</p>\n'
          '      <p>' + bilingual(
              "Every dog tag includes an NFC chip linked to a pet profile, so someone who finds your dog can view their details and contact you.",
              "每枚狗牌內置 NFC，連接專屬寵物檔案，方便拾獲者查看資料並聯絡你。") + '</p>\n'
          '      <a class="ts-start-en" lang="en" href="/custom-pet-tags">Explore custom pet tags</a>\n'
          '      <a class="ts-start-zh" lang="zh-Hant" href="/zh-hant/custom-pet-tags">了解訂製寵物名牌</a>\n'
          '    </div>\n'
          '  </section>\n')
announcement = '  <div class="ts-journey-announcement" id="tsunJourneyAnnouncement" role="status" aria-live="polite"></div>'
replace(announcement, bottom + announcement)

# Preserve every byte of the existing body, including FAQ and intro behavior.
updated_body = source[source.index("<body"):]
if updated_body.replace(bottom, "", 1) != original_body:
    raise SystemExit("Existing storefront body changed outside the new bottom introduction")

page.write_text(source, encoding="utf-8")
print("Added custom pet tag metadata and a bottom-only introduction; existing body preserved.")
