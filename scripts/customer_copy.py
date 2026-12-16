"""Apply shared bilingual copy to the assembled storefront and policy footers."""
from pathlib import Path
import json
import os
import re


def apply(output, preview):
    rates = json.loads(Path("server/shipping-rates.json").read_text())
    if rates["destinations"]["HK"]["cents"] != 0:
        raise ValueError("Review Hong Kong shipping copy")
    price = f"HK${rates['tagCents']/100:g}"
    origin = 'https://' + os.environ['VERCEL_URL'] if preview and os.environ.get('VERCEL_URL') else 'https://www.8tsun8.com'
    image = origin + '/assets/8tsun8-share.jpg'
    auto = 'Once payment is verified and all required details are in, your order is completed automatically. We’ll email you a confirmation and a link to your pet’s NFC profile.'
    auto_zh = '確認付款且資料齊全後，系統會自動完成訂單。我們會電郵訂單確認及 NFC 寵物檔案連結給你。'
    copy = {
        'Return to the website after payment to complete your order.': auto,
        '付款成功後，返回網站完成訂單。': auto_zh,
        'After successful payment, return to the website and submit your delivery details and pet profile.': auto,
        '付款成功後返回網站，填寫並提交快遞資料及寵物檔案。': auto_zh,
        'Enter a valid order email address, check the total and our policies, then continue to Airwallex to pay.':
            'Review the NFC profile, enter your email and delivery details, then check the total and our policies before choosing a payment method.',
        '填寫有效的訂單通知電郵，核對總額及本店政策，再進入 Airwallex 付款。':
            '預覽 NFC 寵物檔案，填寫電郵及收貨資料，核對總額及本店政策，再選擇付款方式。',
        'If payment status is unclear or the details form does not appear, contact us before paying again.':
            'If you’re unsure whether your payment went through, contact us before paying again.',
        '若付款結果不確定或未進入填寫頁':'若付款結果不確定或未收到確認電郵',
        'If you cannot find the details form after paying, keep your order number and confirmation email and ':
            'If prompted, complete only the missing details. If you need help, keep your order number and ',
        '若付款後未看到資料填寫頁，請保留訂單號和付款確認電郵，並':'如有提示，請只補填欠缺的資料。如需協助，請保留訂單號及付款確認電郵，並',
        'If Airwallex offers another currency':'If your payment provider offers another currency',
        '若 Airwallex 提供其他幣種選項':'若付款服務供應商提供其他幣種選項',
        'the details form did not appear after payment':'your confirmation email did not arrive after payment',
        '付款後沒有進入資料頁':'付款後未收到確認電郵',
        'Airwallex payment reference':'payment reference',
        'Airwallex 付款編號':'付款編號',
        'on Airwallex’s payment page':'by your payment provider',
        '銀行卡資料在 Airwallex 付款頁處理':'銀行卡資料由付款服務供應商處理',
        'card payments are handled by Airwallex.':'payments are handled by your chosen payment provider.',
        '銀行卡付款由 Airwallex 處理':'付款由你選用的付款服務供應商處理',
        '<strong>Airwallex:':'<strong>Stripe, PayPal or Airwallex (depending on payment method):',
        '<strong>Airwallex：':'<strong>Stripe、PayPal 或 Airwallex（視乎付款方式）：',
        'Your language preference is also saved in this browser.':'This browser also remembers your language. You can resume an unfinished design for 24 hours after the last edit or choose to delete the draft.',
        '你的語言選擇也會儲存在此瀏覽器。':'瀏覽器亦會記住你的語言選擇。未完成的設計可在最後編輯後 24 小時內繼續，你亦可選擇清除草稿。',
        'The tag is made of 3D-printed resin':'The tag is made of PLA',
        '狗牌以 3D 打印樹脂製成':'狗牌以 PLA 製成',
        'Yes. Contact us to update your details.<br>We also offer an update package for just +HK$10, which covers free profile updates for up to 2 years.':
            'Use your order email to verify your identity and update your NFC profile as often as you like, free of charge. The same link keeps working. The printed number stays unchanged.',
        '可以。請聯絡我們協助更新資料。<br>我們也提供更新套餐，只需加 HK$10，即可在兩年內免費更新檔案內容。':
            '可以。使用下單電郵驗證身分後，即可免費無限次更新 NFC 檔案。網址不變，毋須重新寫入狗牌。已印在狗牌上的電話不會改變。',
        'Please contact us as soon as possible. Once production begins, changes may no longer be possible.':
            'Email us with your order number as soon as possible. You can cancel for a full refund before production starts. Once production begins, changes may no longer be possible.',
        '請盡快與我們聯絡。一旦開始生產，可能無法再進行修改。':
            '請盡快電郵訂單號給我們。製作開始前可取消並獲全額退款，開始製作後則未必能修改。',
        'tsun-payment-method-choice.js?v=10':'tsun-payment-method-choice.js?v=11',
    }
    for path in output.rglob('*.html'):
        text = path.read_text()
        for old, new in copy.items():
            text = text.replace(old, new)
        if path.name == 'audio-credits.html':
            text = text.replace('中華田園犬', '唐狗').replace('Chinese Village Dog', 'Mixed breed')
        if path.name == 'terms.html':
            text = re.sub('The displayed offer needs no code[^<]+', 'Multiple tags are priced by quantity. Review the total before paying. Later price changes do not affect paid orders.', text)
            text = re.sub('目前優惠無需優惠碼[^<]+', '購買多枚狗牌按數量計算。請於付款前核對總額。已付款訂單不受日後價格變動影響。', text)
            text = text.replace('HK$388', price)
        if 'class="ts-home-tag-price"' in text:
            text = text.replace('<p class="ts-home-tag-price" translate="no"><strong>HK$388</strong></p>',f'''<p class="ts-home-tag-price" translate="no"><strong>{price}</strong><button type="button" class="tag-includes" aria-controls="lt-demo"><span class="ts-start-en" lang="en">Unlimited free NFC profile updates</span><span class="ts-start-zh" lang="zh-Hant">NFC 檔案免費無限次更新</span></button></p>''')
            text = text.replace('</head>', '''<style>.ts-home-tag-price .tag-includes{display:block;font-size:clamp(11px,3.18vw,15px);font-weight:500;letter-spacing:0;line-height:1.4;margin-top:4px;color:#466774;text-wrap:balance}
@media(max-height:680px){.ts-home-tag-price .tag-includes{margin-top:2px;font-size:11px}}</style></head>''',1)
        if path.name in ('index.html','custom-pet-tags.html'):
            alt = 'Lucky、Winnie 和 Lola 的專屬 NFC 狗牌' if 'zh-hant' in path.parts else 'Custom NFC pet tags for Lucky, Winnie and Lola'
            text = re.sub(r'<meta (?:property="og:image[^"]*"|name="twitter:card")[^>]*>', '', text)
            text = text.replace('</head>',f'''<meta property="og:image" content="{image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:alt" content="{alt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="{image}">
<meta name="twitter:image:alt" content="{alt}">
</head>''',1)
        path.write_text(text)
