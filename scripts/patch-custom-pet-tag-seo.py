"""Add custom pet tag metadata and the homepage feature above About Us."""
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
templates = Path(__file__).parent
feature_css = (templates / "home-tag-feature.css").read_text(encoding="utf-8")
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
{feature_css}</style>
'''
replace("</head>", head + "</head>")

# The builder reuses the footer. Insert the feature only in the homepage scroller.
feature = (templates / "home-tag-feature.html").read_text(encoding="utf-8")
home_start = source.index('id="tsunEnterGate"')
home_end = source.index('id="tsunJourneyAnnouncement"', home_start)
footer = source.index('<footer class="ts-home-help">', home_start, home_end)
source = source[:footer] + feature + source[footer:]

# Preserve every byte of the existing body, including FAQ and intro behavior.
updated_body = source[source.index("<body"):]
if updated_body.replace(feature, "", 1) != original_body:
    raise SystemExit("Existing storefront body changed outside the new tag feature")

page.write_text(source, encoding="utf-8")
print("Added custom pet tag metadata and the homepage tag feature above About Us.")
