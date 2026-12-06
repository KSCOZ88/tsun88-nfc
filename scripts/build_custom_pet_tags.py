"""Build the static, independently crawlable product pages for 8TSUN8."""
from html import escape
from pathlib import Path
import json
import os

ORIGIN = "https://www.8tsun8.com"
URLS = {"en-HK": "/custom-pet-tags", "zh-Hant-HK": "/zh-hant/custom-pet-tags"}
GUIDE_URLS = {"en-HK": "/nfc-dog-tag-guide", "zh-Hant-HK": "/zh-hant/nfc-dog-tag-guide"}
FRONT = "/assets/lucky-custom-pet-tag-front.webp"
BACK = "/assets/lucky-custom-pet-tag-back.webp"
SHIPPING_RATES = json.loads(Path('server/shipping-rates.json').read_text(encoding='utf-8'))
PRICE_HKD = SHIPPING_RATES['tagCents'] // 100
BREED_COAT_VARIANTS = 98

COPY = {
    "en-HK": {
        "title": "Custom Pet Tags in Hong Kong | Personalised NFC Dog Tags | 8TSUN8",
        "name": "8TSUN8 Custom NFC Pet Tag",
        "heading": "Custom pet tags for your dog",
        "description": "Design a personalised dog ID tag with a breed portrait, colours, name and phone number. Includes an NFC pet profile and standard Hong Kong delivery.",
        "lead": "Pick a portrait that looks like them, choose their colours and add their name and your phone number. Each dog ID tag links to an NFC pet profile.",
        "home": "Home",
        "languageNav": "Page navigation",
        "policyNav": "Shop policies",
        "customise": "Start customising",
        "priceUnit": "per tag",
        "freeHongKongDelivery": "Free standard delivery in Hong Kong",
        "includedCharms": "Includes six customisable back charms.",
        "imageFront": "Front of the green and blue Lucky dog tag featuring a Chinese Village Dog portrait and the name Lucky",
        "imageBack": "Back of the green and blue Lucky dog tag with six charms and a sample contact number",
        "frontCaption": "Front",
        "backCaption": "Back",
        "galleryNote": "Lucky in green and blue · Design preview",
        "featuresHeading": "Make it theirs",
        "features": [
            ("Portrait and colours", "Choose a breed portrait and coat colour, then find a tag colour combination that suits your dog."),
            ("Name and phone number", "Add your dog’s name and your contact number. Choose the style of each of the six included charms on the back."),
        ],
        "nfcHeading": "NFC pet profile",
        "nfcFlow": "Tap the tag with an NFC-enabled phone → Open the profile → Contact the owner",
        "demoButton": "Try Lucky’s NFC profile",
        "demoLabel": "Demo pet profile",
        "demoBreed": "Chinese Village Dog",
        "demoMessage": "If you find me, please help me get home.",
        "demoContact": "Contact owner",
        "demoContactHelp": "On a pet’s own profile, this button calls the owner.",
        "shipping": "Shipping",
        "shippingHeading": "Made to order, shipped to you",
        "shippingCopy": "Allow about 1–3 days for production once we confirm your payment and details. Hong Kong standard shipping is free. Overseas shipping and transit times vary by destination.",
        "returns": "Returns & cancellations",
        "returnsCopy": "You can request a cancellation before production starts. If your order arrives damaged or differs from the design you confirmed, contact us and we’ll help.",
        "faqHeading": "Custom dog tag FAQs",
        "faq": {
            "contact": ("Can I put my dog’s name and my phone number on the tag?",
             "Yes. Your dog’s name goes on the front of the personalised tag, and your phone number goes on the back. Someone who finds your dog can read the number directly from the tag."),
            "breeds": ("Which dog breed portraits and coat colours can I choose?",
             "The customiser has {breed_count} breed portraits with {variant_count} breed and coat colour combinations. First pick your breed, then choose one of its available coats. You can choose the tag colours separately."),
            "nfc": ("How does an NFC dog tag work?",
             "If someone finds your dog, they can tap the tag with an NFC-enabled phone to open your dog’s profile in their browser. From there, they can call you without downloading an app."),
        },
        "breedGroups": {
            "Small breeds": (
                "Poodle", "Bichon Frise", "Pomeranian", "French Bulldog", "Pug", "Chihuahua",
                "Miniature Schnauzer", "West Highland White Terrier", "Yorkshire Terrier", "Dachshund",
                "Maltese", "Pekingese", "Shih Tzu", "Papillon", "Chinese Tu Song",
                "Cavalier King Charles Spaniel", "Jack Russell Terrier", "Italian Greyhound",
            ),
            "Medium breeds": (
                "Chinese Village Dog", "Pembroke Welsh Corgi", "Shiba Inu", "Border Collie",
                "Cocker Spaniel", "Beagle", "Basset Hound", "Shar Pei", "Siberian Husky",
            ),
            "Large breeds": (
                "Golden Retriever", "Labrador Retriever", "Samoyed", "Alaskan Malamute", "Japanese Akita",
                "Doberman", "Old English Sheepdog", "Rough Collie", "Bernese Mountain Dog",
            ),
        },
        "coatExamples": "For example, Poodles come in red-brown, black, grey, white and champagne. Shiba Inu coats include red, black, sesame and white. Labrador Retrievers come in yellow, chocolate and black.",
        "faqDemoLink": "See Lucky’s example NFC profile",
        "nfcGuideLink": "Compare standard, basic NFC and personalised NFC dog tags",
        "contact": "Contact us",
        "policyLocale": "en",
        "ogLocale": "en_HK",
    },
    "zh-Hant-HK": {
        "title": "香港訂製寵物名牌｜NFC 狗牌、名字及電話定製｜8TSUN8",
        "name": "8TSUN8 訂製 NFC 寵物名牌",
        "heading": "為你的狗狗訂製寵物名牌",
        "description": "自選犬種頭像、毛色與配色，加入狗狗名字和聯絡電話。每枚狗牌附 NFC 寵物檔案，已包香港標準配送。",
        "lead": "挑選似牠的犬種頭像和毛色，配搭狗牌顏色，再加上牠的名字與你的聯絡電話。每枚狗牌都連接專屬的 NFC 寵物檔案。",
        "home": "首頁",
        "languageNav": "頁面導覽",
        "policyNav": "商店政策",
        "customise": "開始定製",
        "priceUnit": "／枚",
        "freeHongKongDelivery": "香港標準配送免費",
        "includedCharms": "已包括六個可更換款式的背面配飾。",
        "imageFront": "Lucky 綠藍狗牌正面，印有中華田園犬頭像和 Lucky 的名字",
        "imageBack": "Lucky 綠藍狗牌背面，顯示六個配飾與聯絡電話示例",
        "frontCaption": "正面",
        "backCaption": "背面",
        "galleryNote": "Lucky 綠藍款 · 設計預覽",
        "featuresHeading": "配搭出牠的專屬狗牌",
        "features": [
            ("頭像與配色", "挑選犬種頭像和毛色，再配搭適合牠的狗牌顏色。"),
            ("名字與電話", "加上狗狗的名字和你的聯絡電話，背面已包括六個配飾，每個位置都可更換款式。"),
        ],
        "nfcHeading": "NFC 寵物檔案",
        "nfcFlow": "用支援 NFC 的手機輕觸狗牌 → 開啟檔案 → 聯絡主人",
        "demoButton": "試看 Lucky 的 NFC 檔案",
        "demoLabel": "寵物檔案示例",
        "demoBreed": "中華田園犬",
        "demoMessage": "如果你搵到我，請幫我返屋企。",
        "demoContact": "聯絡主人",
        "demoContactHelp": "在寵物的正式檔案中，按這個按鈕就能致電主人。",
        "shipping": "配送政策",
        "shippingHeading": "按單製作，按地址配送",
        "shippingCopy": "付款及所需資料確認後，預計約 1–3 天製作。香港標準配送免費，其他目的地的運費與送達時間因地區而異。",
        "returns": "退款、退換與取消",
        "returnsCopy": "開始製作前可以申請取消。若收到的狗牌有損壞，或與你確認的設計不符，請聯絡我們處理。",
        "faqHeading": "訂製狗牌常見問題",
        "faq": {
            "contact": ("訂製狗牌可以印名字和電話嗎？",
             "可以。狗牌正面會印上狗狗的名字，背面會印上你的聯絡電話。拾獲狗狗的人可以直接看狗牌上的號碼聯絡你。"),
            "breeds": ("可以揀哪些犬種頭像和毛色？",
             "定製器目前有 {breed_count} 種犬種頭像，合共有 {variant_count} 款犬種與毛色組合。先揀犬種，再從該犬種提供的毛色中挑選，狗牌本身的配色也可以另外選擇。"),
            "nfc": ("NFC 狗牌點用？需要下載 App 嗎？",
             "拾獲狗狗的人可用支援 NFC 的手機輕觸狗牌，在瀏覽器開啟寵物檔案，再按「聯絡主人」致電給你，無需下載 App。"),
        },
        "breedGroups": {
            "小型犬": (
                "貴賓犬（泰迪）", "比熊", "博美", "法國鬥牛犬", "巴哥", "吉娃娃", "迷你雪納瑞",
                "西高地白梗", "約克夏", "臘腸犬", "馬爾濟斯", "北京犬（京巴）", "西施犬",
                "蝴蝶犬", "土松", "騎士查理王小獵犬", "傑克羅素梗", "意大利小靈緹",
            ),
            "中型犬": (
                "中華田園犬", "彭布羅克柯基", "柴犬", "邊境牧羊犬", "可卡犬", "比格犬", "巴吉度",
                "沙皮犬", "哈士奇",
            ),
            "大型犬": (
                "金毛尋回犬", "拉布拉多", "薩摩耶", "阿拉斯加雪橇犬", "日系秋田", "杜賓",
                "古代英國牧羊犬", "蘇格蘭牧羊犬", "伯恩山犬",
            ),
        },
        "coatExamples": "例如，貴賓犬有紅棕、黑、灰、白和香檳色，柴犬有赤柴、黑柴、胡麻柴和白柴，拉布拉多有奶黃、棕和黑色。",
        "faqDemoLink": "查看 Lucky 的 NFC 檔案示例",
        "nfcGuideLink": "比較普通狗牌、傳統 NFC 狗牌和 8TSUN8 訂製狗牌",
        "contact": "聯絡我們",
        "policyLocale": "zh-Hant",
        "ogLocale": "zh_HK",
    },
}


def product_schema(url, copy):
    def delivery_range(low, high):
        return {"@type": "QuantitativeValue", "minValue": low, "maxValue": high, "unitCode": "DAY"}

    return {
        "@context": "https://schema.org",
        "@type": "Product",
        "@id": f"{url}#tag",
        "name": copy["name"],
        "description": copy["description"],
        "url": url,
        "image": [ORIGIN + FRONT, ORIGIN + BACK],
        "brand": {"@type": "Brand", "name": "8TSUN8"},
        "offers": {
            "@type": "Offer",
            "url": url,
            "price": f"{PRICE_HKD:.2f}",
            "priceCurrency": "HKD",
            "availability": "https://schema.org/InStock",
            "itemCondition": "https://schema.org/NewCondition",
            "shippingDetails": [
                {
                    "@type": "OfferShippingDetails",
                    "shippingDestination": {"@type": "DefinedRegion", "addressCountry": country},
                    "shippingRate": {"@type": "MonetaryAmount", "value": rate["cents"] / 100, "currency": "HKD"},
                    **({"deliveryTime": {
                        "@type": "ShippingDeliveryTime",
                        "handlingTime": delivery_range(1, 3),
                        "transitTime": delivery_range(1, 3),
                    }} if country == "HK" else {}),
                }
                for country, rate in SHIPPING_RATES["destinations"].items() if rate["cents"] is not None
            ],
            "seller": {
                "@type": "Organization",
                "name": "8TSUN8",
                "url": ORIGIN,
                "hasMerchantReturnPolicy": {
                    "@type": "MerchantReturnPolicy",
                    "merchantReturnLink": f"{ORIGIN}/returns.html",
                },
            },
        },
    }


def nfc_demo(copy):
    c = {key: escape(value) for key, value in copy.items() if key.startswith("demo")}
    return f"""<details class="nfc-demo" id="nfc-demo">
      <summary>{c['demoButton']}</summary>
      <div class="nfc-demo-profile">
        <p class="nfc-demo-label">{c['demoLabel']}</p>
        <img src="{FRONT}" width="560" height="640" loading="lazy" alt="">
        <p class="nfc-demo-name">Lucky</p>
        <p>{c['demoBreed']}</p>
        <p class="nfc-demo-message">{c['demoMessage']}</p>
        <button type="button" disabled>{c['demoContact']}</button>
        <p class="nfc-demo-hint">{c['demoContactHelp']}</p>
      </div>
    </details>"""


def build_page(locale, copy, preview):
    # Escape all copy before placing it in HTML attributes or text.
    c = {key: escape(value) for key, value in copy.items() if isinstance(value, str)}
    url = ORIGIN + URLS[locale]
    alternate_locale = next(item for item in URLS if item != locale)
    alternate_label = "English" if locale == "zh-Hant-HK" else "中文"
    alternate_og_locale = COPY[alternate_locale]["ogLocale"]
    features = "\n".join(
        f'<article class="feature"><h3>{escape(heading)}</h3><p>{escape(body)}</p></article>'
        for heading, body in copy["features"]
    )
    breed_groups = copy["breedGroups"]
    breed_count = sum(len(names) for names in breed_groups.values())
    breed_separator = "、" if locale == "zh-Hant-HK" else ", "
    breed_list = "".join(
        f"<dt>{escape(group)} ({len(names)})</dt><dd>{escape(breed_separator.join(names))}</dd>"
        for group, names in breed_groups.items()
    )
    breed_guide = f'<dl class="faq-breed-list">{breed_list}</dl><p>{c["coatExamples"]}</p>'
    faq = "\n".join(
        f'<details><summary>{escape(question)}</summary>'
        f'<p>{escape(answer.format(breed_count=breed_count, variant_count=BREED_COAT_VARIANTS))}</p>'
        + (breed_guide if topic == "breeds" else "")
        + (f'<p><a href="{GUIDE_URLS[locale]}">{c["nfcGuideLink"]}</a></p>' if topic == "nfc" else "")
        + "</details>"
        for topic, (question, answer) in copy["faq"].items()
    )
    robots = '<meta name="robots" content="noindex, nofollow">' if preview else ""
    schema = json.dumps(product_schema(url, copy), ensure_ascii=False).replace("<", "\\u003c")
    language_query = f"lang={c['policyLocale']}"
    shipping_url = f"/shipping.html?{language_query}"
    returns_url = f"/returns.html?{language_query}"
    free_delivery = ""
    if SHIPPING_RATES["destinations"]["HK"]["cents"] == 0:
        free_delivery = f'<span class="price-delivery">{c["freeHongKongDelivery"]}</span>'
    return f"""<!doctype html>
<html lang="{locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{c['title']}</title>
<meta name="description" content="{c['description']}">
{robots}
<link rel="canonical" href="{url}">
<link rel="alternate" hreflang="en-HK" href="{ORIGIN}{URLS['en-HK']}">
<link rel="alternate" hreflang="zh-Hant-HK" href="{ORIGIN}{URLS['zh-Hant-HK']}">
<link rel="alternate" hreflang="x-default" href="{ORIGIN}{URLS['en-HK']}">
<link rel="icon" type="image/png" sizes="96x96" href="/assets/8tsun8-icon.png">
<link rel="stylesheet" href="/assets/custom-pet-tags.css">
<meta property="og:type" content="website">
<meta property="og:site_name" content="8TSUN8">
<meta property="og:title" content="{c['title']}">
<meta property="og:description" content="{c['description']}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{ORIGIN}{FRONT}">
<meta property="og:image:alt" content="{c['imageFront']}">
<meta property="og:locale" content="{c['ogLocale']}">
<meta property="og:locale:alternate" content="{alternate_og_locale}">
<script type="application/ld+json">{schema}</script>
</head>
<body>
<header class="site-header">
  <div class="shell">
    <a class="brand" href="/?{language_query}"><img src="/assets/8tsun8-icon.png" width="32" height="32" alt="">8TSUN8</a>
    <nav aria-label="{c['languageNav']}">
      <a href="/?{language_query}">{c['home']}</a>
      <a href="{URLS[alternate_locale]}" lang="{alternate_locale}" hreflang="{alternate_locale}">{alternate_label}</a>
    </nav>
  </div>
</header>
<main class="shell">
  <section class="hero" aria-labelledby="product-title">
    <div>
      <h1 id="product-title">{c['heading']}</h1>
      <p class="lead">{c['lead']}</p>
      <div class="purchase">
        <p class="price"><span><strong>HK${PRICE_HKD}</strong> <span class="price-unit">{c['priceUnit']}</span></span>{free_delivery}</p>
        <p class="micro">{c['includedCharms']}</p>
        <a class="cta" href="/?design=pet-tag&amp;{language_query}">{c['customise']}</a>
      </div>
    </div>
    <div class="gallery">
      <figure>
        <img src="{FRONT}" width="560" height="640" fetchpriority="high" alt="{c['imageFront']}">
        <figcaption>{c['frontCaption']}</figcaption>
      </figure>
      <figure>
        <img src="{BACK}" width="560" height="640" alt="{c['imageBack']}">
        <figcaption>{c['backCaption']}</figcaption>
      </figure>
      <p>{c['galleryNote']}</p>
    </div>
  </section>
  <section class="details" aria-labelledby="features-title">
    <h2 id="features-title">{c['featuresHeading']}</h2>
    <div class="features">
      {features}
      <article class="feature">
        <h3>{c['nfcHeading']}</h3>
        <p>{c['nfcFlow']}</p>
        {nfc_demo(copy)}
      </article>
    </div>
    <div class="info">
      <article><h3>{c['shippingHeading']}</h3><p>{c['shippingCopy']} <a href="{shipping_url}">{c['shipping']}</a></p></article>
      <article><h3>{c['returns']}</h3><p>{c['returnsCopy']} <a href="{returns_url}">{c['returns']}</a></p></article>
    </div>
  </section>
  <section class="product-faq" id="faq" aria-labelledby="faq-title">
    <h2 id="faq-title">{c['faqHeading']}</h2>
    <div class="product-faq-questions">
      {faq}
    </div>
    <a href="#nfc-demo">{c['faqDemoLink']}</a>
  </section>
</main>
<footer class="site-footer">
  <div class="shell">
    <span>8TSUN8</span>
    <nav aria-label="{c['policyNav']}">
      <a href="/contact.html?{language_query}">{c['contact']}</a>
      <a href="{shipping_url}">{c['shipping']}</a>
      <a href="{returns_url}">{c['returns']}</a>
    </nav>
  </div>
</footer>
</body>
</html>
"""


def build_product_pages(output, preview):
    for locale, path in URLS.items():
        page = output / f"{path.lstrip('/')}.html"
        page.parent.mkdir(parents=True, exist_ok=True)
        page.write_text(build_page(locale, COPY[locale], preview), encoding="utf-8")


if __name__ == "__main__":
    build_product_pages(Path("dist"), os.environ.get("VERCEL_ENV") == "preview")
