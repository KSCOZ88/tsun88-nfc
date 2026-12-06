"""Build the bilingual comparison guide for dog ID tags and GPS trackers."""

from html import escape

from build_custom_pet_tags import COPY, FRONT, GUIDE_URLS, ORIGIN, URLS, nfc_demo


APPLE_NFC = "https://developer.apple.com/documentation/corenfc/adding-support-for-background-tag-reading"
GPS_EXPLAINER = "https://help.tractive.com/hc/en-us/articles/205663101-How-does-it-work-How-can-I-find-my-pet-with-a-Tractive-tracker"

GUIDE_COPY = {
    "en-HK": {
        "title": "NFC Dog Tags vs Phone-Number Tags vs GPS Trackers | 8TSUN8",
        "heading": "NFC dog tags, phone-number tags and GPS trackers",
        "description": "Compare how each dog tag or tracker works, whether it can show a location, and what a finder needs to contact you. Try Lucky’s NFC profile.",
        "lead": "A phone-number tag gives the finder a number to call. An NFC dog tag can open a pet profile. A GPS tracker can send your dog’s location to your phone.",
        "productLink": "Explore personalised NFC dog tags",
        "comparison": "What each option can do",
        "columns": ("Type", "What it does", "What you need"),
        "rows": [
            ("Phone-number tag", "The finder reads the number and calls you.", "A legible, up-to-date phone number on the tag."),
            ("NFC dog tag", "The finder taps the tag to open a profile and contact you.", "An NFC-enabled phone to read the tag and internet access to open the profile."),
            ("GPS tracker", "You can check your dog’s location in an app.", "A charged tracker. Many models also rely on mobile coverage and a subscription."),
        ],
        "example": "What does the finder see when they tap Lucky’s tag?",
        "howTo": "Bring an NFC-enabled phone close to the tag and open the notification or link. In the browser, the finder can see your dog’s profile and tap to call you. Try the preview below.",
        "fallback": "When a phone can’t read NFC or get online, the finder can still read the phone number printed on the back of an 8TSUN8 tag.",
        "choice": "Which option fits your dog?",
        "choiceText": "Choose a phone-number tag for a simple way to leave your contact details. Choose NFC if you also want to share a pet profile, such as care notes. If you want to check your dog’s location before anyone finds them, consider a GPS tracker alongside an ID tag.",
        "sources": "Further reading",
        "apple": "Apple on reading NFC tags with an iPhone",
        "gps": "How a pet GPS tracker sends its location",
    },
    "zh-Hant-HK": {
        "title": "NFC 狗牌、普通電話狗牌和 GPS 追蹤器有咩分別？｜8TSUN8",
        "heading": "NFC 狗牌、普通電話狗牌和 GPS 追蹤器有咩分別？",
        "description": "比較三種狗牌及追蹤器的用途、能否查看位置，以及拾獲者如何聯絡狗主。即場試看 Lucky 的 NFC 寵物檔案。",
        "lead": "普通電話狗牌讓拾獲者直接看到聯絡號碼，NFC 狗牌可以開啟寵物檔案，GPS 追蹤器則可以把狗狗的位置傳送到你的手機。",
        "productLink": "查看訂製 NFC 狗牌",
        "comparison": "三種方式各有甚麼用途？",
        "columns": ("類型", "可以做到甚麼", "使用條件"),
        "rows": [
            ("普通電話狗牌", "拾獲者看牌上的電話，直接致電主人。", "牌上的電話要清晰，亦要用有效號碼。"),
            ("NFC 狗牌", "拾獲者用手機輕觸狗牌，打開寵物檔案並聯絡主人。", "用支援 NFC 的手機讀取狗牌，再上網開啟檔案。"),
            ("GPS 追蹤器", "主人可以在 App 查看狗狗的位置。", "追蹤器須有電。很多型號亦需要流動網絡覆蓋及訂閱服務。"),
        ],
        "example": "手機輕觸 Lucky 的狗牌之後，會看到甚麼？",
        "howTo": "用支援 NFC 的手機靠近狗牌，點開畫面上的通知或連結。拾獲者可以在瀏覽器查看寵物檔案，再按「聯絡主人」致電給你。下面可以試看示例。",
        "fallback": "如果手機讀不到 NFC，或者當時上不到網，仍然可以直接看 8TSUN8 狗牌背面印着的聯絡電話。",
        "choice": "你的狗狗適合哪一種？",
        "choiceText": "如果只想留一個聯絡電話，普通電話狗牌已能做到。想另外分享照顧注意事項等資料，可以揀 NFC 狗牌。如果希望在有人拾獲狗狗之前查看牠的位置，可以同時使用 GPS 追蹤器和身份牌。",
        "sources": "延伸閱讀",
        "apple": "Apple 的 iPhone NFC 讀取說明",
        "gps": "寵物 GPS 追蹤器如何傳送位置",
    },
}


def build_guide(locale, preview):
    copy = GUIDE_COPY[locale]
    c = {key: escape(value) for key, value in copy.items() if isinstance(value, str)}
    product = COPY[locale]
    language_query = escape(product["policyLocale"])
    alternate = next(item for item in GUIDE_URLS if item != locale)
    alternate_label = "English" if locale == "zh-Hant-HK" else "中文"
    robots = '<meta name="robots" content="noindex, nofollow">' if preview else ""
    columns = "".join(f'<th scope="col">{escape(head)}</th>' for head in copy["columns"])
    rows = "\n".join(
        f'<tr><th scope="row">{escape(label)}</th><td>{escape(use)}</td><td>{escape(requirements)}</td></tr>'
        for label, use, requirements in copy["rows"]
    )
    return f"""<!doctype html>
<html lang="{locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{c['title']}</title>
<meta name="description" content="{c['description']}">
{robots}
<link rel="canonical" href="{ORIGIN}{GUIDE_URLS[locale]}">
<link rel="alternate" hreflang="en-HK" href="{ORIGIN}{GUIDE_URLS['en-HK']}">
<link rel="alternate" hreflang="zh-Hant-HK" href="{ORIGIN}{GUIDE_URLS['zh-Hant-HK']}">
<link rel="alternate" hreflang="x-default" href="{ORIGIN}{GUIDE_URLS['en-HK']}">
<link rel="icon" type="image/png" sizes="96x96" href="/assets/8tsun8-icon.png">
<link rel="stylesheet" href="/assets/custom-pet-tags.css">
</head>
<body>
<header class="site-header">
  <div class="shell">
    <a class="brand" href="/?lang={language_query}"><img src="/assets/8tsun8-icon.png" width="32" height="32" alt="">8TSUN8</a>
    <nav aria-label="{escape(product['languageNav'])}">
      <a href="{URLS[locale]}">{c['productLink']}</a>
      <a href="{GUIDE_URLS[alternate]}" lang="{alternate}" hreflang="{alternate}">{alternate_label}</a>
    </nav>
  </div>
</header>
<main class="shell nfc-guide">
  <article>
    <header class="guide-intro">
      <div>
        <h1>{c['heading']}</h1>
        <p class="lead">{c['lead']}</p>
      </div>
      <img src="{FRONT}" width="560" height="640" alt="{escape(product['imageFront'])}">
    </header>
    <section aria-labelledby="tag-comparison">
      <h2 id="tag-comparison">{c['comparison']}</h2>
      <table class="guide-comparison" aria-labelledby="tag-comparison">
        <thead><tr>{columns}</tr></thead>
        <tbody>{rows}</tbody>
      </table>
    </section>
    <section aria-labelledby="tag-example">
      <h2 id="tag-example">{c['example']}</h2>
      <p>{c['howTo']}</p>
      {nfc_demo(product)}
      <p>{c['fallback']}</p>
    </section>
    <section aria-labelledby="tag-choice">
      <h2 id="tag-choice">{c['choice']}</h2>
      <p>{c['choiceText']}</p>
      <a class="cta" href="{URLS[locale]}">{c['productLink']}</a>
    </section>
    <footer class="guide-sources">
      <h2>{c['sources']}</h2>
      <ul>
        <li><a href="{APPLE_NFC}">{c['apple']}</a></li>
        <li><a href="{GPS_EXPLAINER}">{c['gps']}</a></li>
      </ul>
    </footer>
  </article>
</main>
</body>
</html>
"""


def build_guide_pages(output, preview):
    for locale, path in GUIDE_URLS.items():
        page = output / f"{path.lstrip('/')}.html"
        page.parent.mkdir(parents=True, exist_ok=True)
        page.write_text(build_guide(locale, preview), encoding="utf-8")
