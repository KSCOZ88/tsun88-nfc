"""Customer-facing design steps and a bilingual order breakdown."""
import json


def install_copy(page, replace):
    # Localise new design labels with the existing engine. Do not change the
    # meaning of shared fields such as "Pet name" in the public NFC profile.
    copy = {}

    def label(zh, en):
        copy[zh] = en
        return zh

    steps = [
        ('宠物名字', '牠的名字', 'Their name'),
        ('狗狗头像', '牠的模樣', 'Their portrait'),
        ('底板', '專屬配色', 'Colours'),
        ('背面配饰', '背面設計', 'Back design'),
    ]
    for before, zh, en in steps:
        page = replace(page, f'<span>{before}</span>', f'<span>{label(zh,en)}</span>')
        if before in ('狗狗头像','背面配饰'):
            page = replace(page, f'<h3>{before}</h3>', f'<h3>{zh}</h3>')
    page = replace(page, "['寵物名字', '狗狗頭像', '底板配色', '背面裝飾']", repr([s[1] for s in steps]))
    page = replace(page, "['Pet name', 'Dog portrait', 'Tag colours', 'Back charms']", repr([s[2] for s in steps]))
    page = replace(page, "en?'Choose your tag colours':'選擇狗牌配色'", "en?'Colours':'專屬配色'")
    page = replace(page, "(en?'Upper plate':'上底板'):(en?'Lower plate & loop':'下底板與掛孔')",
                         "(en?'Portrait background':'頭像背景'):(en?'Name & loop':'名字底色與掛孔')")
    page = replace(page, "'上下底板不能同時選白色'", "'兩種配色不能同時選白色'")
    for source, zh, en in [
        ('先告诉我 TA 的名字','牠叫甚麼名字？','What’s their name?'),
        ('先留下联系主人的方式','主人聯絡資料','Owner contact details'),
        ('姓名和电话会显示在左侧狗牌背面。填写后，再挑选下方的小配饰。',
         '你的稱呼和電話會印在名牌背面。','Your name and phone number will be printed on the back.'),
        ('看看它的专属狗牌，再为它建立 NFC 档案。','確認正反面後，即可預覽牠的 NFC 檔案。',
         'Check both sides before previewing their NFC profile.'),
        ('专属名字','牠的名字','Their name'),
        ('它的模样','牠的模樣','Their portrait'),
        ('正面 · 它的名字','正面 · 牠的名字','Front · Their name'),
        ('下一步：建立 NFC 档案','下一步 · NFC 檔案','Next · NFC profile'),
        ('请打开正反面效果图，核对名字、电话号码和配饰。号码一旦打印便无法修改；如需更改，请返回修改并重新确认。',
         '請核對名字、電話和配飾。名牌印製後，牌上的號碼便不能更改。',
         'Check the names, phone number and charms. The printed number cannot be changed once the tag is made.'),
    ]:
        page = replace(page, '>'+source+'<', '>'+label(zh,en)+'<')
    page = replace(page, '<label for="firstName">宠物名字</label>', '<label for="firstName">牠的名字</label>')
    page = replace(page, '<span class="lt-zh">建立牠的 NFC 檔案</span><span class="lt-en">Create your pet’s NFC profile</span>',
                         '<span class="lt-zh">牠的 NFC 檔案</span><span class="lt-en">Their NFC profile</span>')
    page = replace(page, "open?'核对宠物名字、主人称呼和联系电话，再继续付款。'",
                   "open?'" + label('核對名字與電話後，即可預覽 NFC 檔案。',
                                    'Check the names and phone number before previewing the NFC profile.') + "'")

    # Both breakpoints use the same summary, including on mobile before the
    # NFC step. The final checkout still owns the original totals and controls.
    page = replace(page, '#confirm #reviewPricingSlot{display:none}',
                         '#confirm #reviewPricingSlot{display:block}')
    page = replace(page, " const slot=media.matches?checkoutSlot:reviewSlot;",
                   " const slot=media.matches&&!reviewSlot.closest('.active')?checkoutSlot:reviewSlot;")
    page = replace(page," if(media.addEventListener)media.addEventListener('change',sync);\n else media.addListener(sync);",
                   """ new MutationObserver(sync).observe(document.getElementById('confirm'),{attributes:true,attributeFilter:['class']});
 if(media.addEventListener)media.addEventListener('change',sync);
 else media.addListener(sync);""")

    page = replace(page, '<span>狗牌限时价</span><b id="priceBaseSubtotal">HK$299</b>',
                         '<span id="priceTagLabel" translate="no"></span><b id="priceBaseSubtotal"></b>')
    page = replace(page, '<div id="priceShippingLine"', '<div class="checkout-price-row" id="priceNfcLine"><span>' +
                   label('NFC 寵物檔案','NFC pet profile') + '</span><b>' + label('已包括','Included') +
                   '</b></div><div id="priceShippingLine"')
    page = replace(page, '<span>应付总额</span><b id="priceGrandTotal">',
                         '<span id="priceTotalLabel" translate="no"></span><b id="priceGrandTotal">')
    page = replace(page, "document.getElementById('priceShippingAmount').textContent=postage;",
                   """const pendingText=country?paymentRecoveryCopy('暫未能計算','Not available'):
    paymentRecoveryCopy('填寫地址後計算','Calculated after you enter your address');
  line.dataset.pending=String(pending);
  document.getElementById('priceShippingAmount').textContent=pending?pendingText:postage;""")
    page = replace(page, "document.getElementById('checkoutDesktopShipping').textContent=postage;",
                   """document.getElementById('checkoutDesktopShipping').textContent=pending?pendingText:postage;
  definitive.parentElement.classList.toggle('quote-pending',pending);""")
    page = replace(page, 'if(baseSubtotal)baseSubtotal.textContent=`${money(pricing.promoUnitPrice)} × ${pricing.itemCount} = ${money(pricing.baseSubtotal)}`;',
                   """const one=pricing.itemCount===1, tagName=pricing.details[0].petName;
  document.getElementById('priceTagLabel').textContent=one?
    paymentRecoveryCopy(tagName+' 專屬寵物名牌',tagName+' · Custom pet tag'):
    paymentRecoveryCopy('訂製寵物名牌','Custom pet tags')+' × '+pricing.itemCount;
  if(baseSubtotal)baseSubtotal.textContent=money(pricing.baseSubtotal);""")
    page = replace(page, """if(decorSubtotal)decorSubtotal.textContent=money(pricing.decorSubtotal);
  if(grandTotal)grandTotal.textContent=displayedTotal;
  const modern=needsCheckoutShipping(order);""",
                   """if(decorSubtotal)decorSubtotal.textContent=money(pricing.decorSubtotal);
  const modern=needsCheckoutShipping(order);
  if(modern&&!pricing.billableDecorCount){
    decorLabel.textContent=paymentRecoveryCopy(included+' 個背面配飾',included+' back charms');
    decorSubtotal.textContent=paymentRecoveryCopy('已包括','Included');
  }
  decorLabel.parentElement.hidden=modern&&!pricing.decorCount;
  document.getElementById('priceNfcLine').hidden=!modern;
  const awaitingQuote=document.getElementById('priceShippingLine').dataset.pending==='true';
  document.getElementById('priceTotalLabel').textContent=awaitingQuote?
    paymentRecoveryCopy('商品小計','Subtotal'):paymentRecoveryCopy('應付總額','Total due');
  if(grandTotal)grandTotal.textContent=awaitingQuote?money(pricing.baseSubtotal+pricing.decorSubtotal):displayedTotal;""")
    page = replace(page, 'if(headline)headline.textContent=money(pricing.promoUnitPrice);',
                         "if(headline)headline.textContent=modern?paymentRecoveryCopy('訂單摘要','Order summary'):money(pricing.promoUnitPrice);")
    page = replace(page, '</head>', """<style>
#checkout .checkout-final-total.quote-pending{display:none}
#checkoutPricing .checkout-price-row,#checkoutDesktopAmounts .checkout-price-row{align-items:baseline;line-height:1.45}
#checkoutPricing .checkout-price-row>span{overflow-wrap:anywhere}
#checkoutPricing .checkout-price-row>b:not(#priceShippingAmount){white-space:nowrap}
#checkoutPricing #priceNfcLine b,#checkoutPricing #priceDecorSubtotal{color:#23695e;font-weight:600}
#priceShippingLine[data-pending=true] #priceShippingAmount,#checkoutDesktopAmounts #checkoutDesktopShipping{max-width:70%;text-wrap:balance}
#priceShippingLine[data-pending=true] #priceShippingAmount{font-weight:500}
</style></head>""")
    anchor = 'id="tsun-locale-data">{"en":{'
    page = replace(page, anchor, anchor+json.dumps(copy, ensure_ascii=False)[1:-1]+',')
    page = replace(page, "setText(panel.querySelector('h3'),en?'Colours':'專屬配色');",
                   """panel.querySelector('h3').translate=false;
  const pet=state.petName.trim();
  setText(panel.querySelector('h3'),pet?(en?'Choose '+pet+'’s colours':'為 '+pet+' 挑選配色'):(en?'Colours':'專屬配色'));""")
    page = replace(page, "  find('home').hidden=!done;", """  find('home').hidden=!done;
  root.dispatchEvent(new CustomEvent('tag-receipt',{detail:{mode,order}}));""")
    from pathlib import Path
    actions = """<div id="designExports" translate="no">
<button type="button" id="designSave" aria-haspopup="dialog" aria-controls="imageDialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg><span></span></button>
<button type="button" id="designShare"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V2m-5 5 5-5 5 5M7 10H4v11h16V10h-3"/></svg><span></span></button>
</div>"""
    anchor = '<div class="finale-sources"'
    page = replace(page, anchor, actions+anchor)
    return replace(page, '</body>', Path(__file__).with_name('design_share.html').read_text(encoding='utf-8')+'</body>')
