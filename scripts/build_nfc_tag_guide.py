"""Build the bilingual guide comparing three types of dog tags."""

from html import escape

from build_custom_pet_tags import COPY, FRONT, GUIDE_URLS, ORIGIN, URLS, nfc_demo


APPLE_NFC = "https://developer.apple.com/documentation/corenfc/adding-support-for-background-tag-reading"

GUIDE_COPY = {
    "en-HK": {
        "title": "Dog Tag Comparison: Standard, Basic NFC and Personalised NFC | 8TSUN8",
        "heading": "Standard, basic NFC and personalised NFC dog tags",
        "description": "Compare the design and features of standard dog tags, basic NFC tags and 8TSUN8 personalised NFC tags. Try Lucky’s NFC pet profile.",
        "lead": "Compare what goes on the tag and what a finder can see. With 8TSUN8, you can design a tag around your dog’s portrait, then link it to a pet profile with contact details and care notes.",
        "productLink": "Explore personalised NFC dog tags",
        "comparison": "Dog tag designs and features",
        "columns": ("Type", "On the tag", "How someone can contact you"),
        "rows": [
            ("Standard dog tag", "Usually a name and phone number, or a QR code.", "Read the printed number or scan the QR code to see the linked contact details."),
            ("Basic NFC dog tag", "Usually a name and phone number, or a QR code, with an NFC chip built in.", "On a basic contact-only model, tapping with an NFC-enabled phone opens the owner’s contact number."),
            ("8TSUN8 personalised NFC tag", "Choose a dog breed portrait, coat colour, tag colours and name. Your contact number is printed on the back.", "Tap to open a pet profile with a photo, breed, care notes and a button to call the owner, depending on the information provided."),
        ],
        "example": "What does the finder see when they tap Lucky’s tag?",
        "howTo": "Bring an NFC-enabled phone close to the tag and open the notification or link. In the browser, the finder can see your dog’s profile and tap to call you. Try the preview below.",
        "fallback": "When a phone can’t read NFC or get online, the finder can still read the phone number printed on the back of an 8TSUN8 tag.",
        "choice": "Which option fits your dog?",
        "choiceText": "A standard tag suits dogs that need simple contact details. A basic NFC tag also lets someone read those details with a tap. Choose 8TSUN8 if you want to design a tag that looks like your dog and give the finder more information about them.",
        "sources": "Further reading",
        "apple": "Apple on reading NFC tags with an iPhone",
    },
    "zh-Hant-HK": {
        "title": "狗牌比較：普通狗牌、傳統 NFC 狗牌與訂製 NFC 狗牌｜8TSUN8",
        "heading": "普通狗牌、傳統 NFC 狗牌與 8TSUN8 訂製狗牌有咩分別？",
        "description": "比較普通狗牌、傳統 NFC 狗牌和 8TSUN8 訂製 NFC 狗牌的外觀與功能。自選狗狗頭像與配色，輕觸狗牌即可開啟寵物檔案。",
        "lead": "看看三種狗牌的外觀，以及拾獲者拿到狗牌後會看到甚麼。8TSUN8 讓你親手配搭狗狗的頭像和毛色，輕觸狗牌還能開啟專屬寵物檔案。",
        "productLink": "查看訂製 NFC 狗牌",
        "comparison": "三種狗牌的外觀與功能",
        "columns": ("狗牌類型", "外觀", "如何聯絡主人"),
        "rows": [
            ("普通狗牌", "通常印上名字和電話，或印有 QR Code。", "直接看牌上的號碼，或掃 QR Code 查看連結內的聯絡資料。"),
            ("傳統 NFC 狗牌", "外觀通常同樣是名字、電話或 QR Code，牌內加了 NFC 晶片。", "以基本聯絡款為例，用支援 NFC 的手機輕觸，即可開啟主人的聯絡電話。"),
            ("8TSUN8 訂製 NFC 狗牌", "自選犬種頭像、毛色和狗牌配色，正面加上名字，背面印聯絡電話。", "輕觸開啟寵物檔案。視主人填寫的資料，可查看照片、品種、照顧注意事項，並一鍵致電主人。"),
        ],
        "example": "手機輕觸 Lucky 的狗牌之後，會看到甚麼？",
        "howTo": "用支援 NFC 的手機靠近狗牌，點開畫面上的通知或連結。拾獲者可以在瀏覽器查看寵物檔案，再按「聯絡主人」致電給你。下面可以試看示例。",
        "fallback": "如果手機讀不到 NFC，或者當時上不到網，仍然可以直接看 8TSUN8 狗牌背面印着的聯絡電話。",
        "choice": "你的狗狗適合哪一種？",
        "choiceText": "普通狗牌適合直接展示聯絡資料。傳統 NFC 聯絡款多了手機輕觸讀取電話的方式。如果想把狗牌設計成自家狗狗的樣子，同時讓拾獲者知道牠是誰、需要怎樣照顧，可以揀 8TSUN8 訂製 NFC 狗牌。",
        "sources": "延伸閱讀",
        "apple": "Apple 的 iPhone NFC 讀取說明",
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
        f'<tr><th scope="row">{escape(label)}</th><td>{escape(appearance)}</td><td>{escape(contact)}</td></tr>'
        for label, appearance, contact in copy["rows"]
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
