"""Apply the four-step builder and included back charms to the assembled storefront."""
import json
from pathlib import Path
import re

path = Path("index.html")
source = path.read_text(encoding="utf-8")


def replace(old, new):
    global source
    if source.count(old) != 1:
        raise SystemExit(f"Back charms patch anchor missing or ambiguous: {old[:140]}")
    source = source.replace(old, new, 1)


def substitute(pattern, replacement):
    match = re.search(pattern, source, re.S)
    if not match:
        raise SystemExit(f"Back charms patch block missing: {pattern[:140]}")
    replace(match[0], replacement)


substitute(r'<button class="tab" data-tab="decor-front"[^>]*>.*?</button>', "")
replace('data-tab="decor-back" data-step-number="5"><span class="builder-step-number" aria-hidden="true">5',
        'data-tab="decor-back" data-step-number="4"><span class="builder-step-number" aria-hidden="true">4')
replace('<div class="panel" id="panel-decor-front"><div id="decorGridFront"></div></div>', "")
replace("const CUSTOMIZE_STEPS=['name','face','base','decor-front','decor-back'];",
        "const CUSTOMIZE_STEPS=['name','face','base','decor-back'];")
replace("#customize .tabs{grid-template-columns:repeat(5,minmax(0,1fr))!important}",
        "#customize .tabs{grid-template-columns:repeat(4,minmax(0,1fr))!important}")
replace("'寵物名字', '狗狗頭像', '底板配色', '正面裝飾', '背面裝飾'",
        "'寵物名字', '狗狗頭像', '底板配色', '背面裝飾'")
replace("'Pet name', 'Dog portrait', 'Tag colours', 'Front charms', 'Back charms'",
        "'Pet name', 'Dog portrait', 'Tag colours', 'Back charms'")

substitute(r'          <fieldset class="contact-font-picker">.*?</fieldset>\n', "")
substitute(r'function syncContactFontControls\(\)\{.*?\n\}\n', "")
replace("  syncContactFontControls();\n", "")

replace("const state={petName:'',contactFont:'classic'",
        """// Keep the original design format available for existing order previews and print files.
const INCLUDED_BACK_CHARMS_VERSION=2;
const DEFAULT_BACK_CHARMS=['heart','star','cloud','flower','stud','ribbon'];
function defaultBackCharms(colour=CHARM_COLOURS[0]){
  return BACK_DECOR_SLOTS.map(({slot,x,y},index)=>({
    id:'back-default-'+slot,key:DEFAULT_BACK_CHARMS[index],color:colour,side:'back',slot,x,y
  }));
}
const state={designVersion:INCLUDED_BACK_CHARMS_VERSION,petName:'',contactFont:'classic'""")
replace("decorSideColours:{front:'',back:''},decorItems:{front:[],back:[]},selectedDecorId:null",
        "decorSideColours:{front:'',back:CHARM_COLOURS[0]},decorItems:{front:[],back:defaultBackCharms()},selectedDecorId:null")
replace("function captureTagDesign(){return {petName:",
        "function captureTagDesign(){return {designVersion:state.designVersion,petName:")
replace("state.petName=design.petName||'Lucky';state.contactFont=normalizeContactFont(design.contactFont);",
        """state.petName=design.petName||'Lucky';state.designVersion=design.designVersion;state.contactFont=state.designVersion===INCLUDED_BACK_CHARMS_VERSION?'classic':normalizeContactFont(design.contactFont);""")
replace("state.decorItems={front:[],back:[]};state.decorSideColours={front:'',back:''};",
        """state.designVersion=INCLUDED_BACK_CHARMS_VERSION;state.contactFont='classic';state.decorItems={front:[],back:defaultBackCharms()};state.decorSideColours={front:'',back:CHARM_COLOURS[0]};""")

substitute(r"function setFrontSlot\(slot,key,side='front'\)\{.*?\n\}\n", """function setBackCharm(slot,key){
  if(!accessoryByKey(key))return;
  const pos=frontSlotByNumber(slot,'back');if(!pos)return;
  const existing=frontItemBySlot(slot,'back');
  const colour=sideDecorColour('back')||decorColourOptions()[0];
  if(existing){
    existing.key=key;
    state.selectedDecorId=existing.id;
  }else{
    const item={id:'d'+(decorSeq++),key,color:colour,side:'back',slot:pos.slot,x:pos.x,y:pos.y};
    state.decorItems.back.push(item);state.selectedDecorId=item.id;
  }
  applySideDecorColour('back',colour);
  state.activeAccessoryKey=key;
  renderAll();
}
""")
substitute(r'function addDecor\(key,side\)\{.*?\n\}\nfunction deleteSelected\(\)\{.*?\n\}\n', "")
replace("const emptyDecorAdvanceAcknowledged={front:false,back:false};\nfunction resetEmptyDecorAdvanceAcknowledgement(){emptyDecorAdvanceAcknowledged.front=false;emptyDecorAdvanceAcknowledged.back=false;}\n", "")
replace("furthestCustomizeStep=0;resetEmptyDecorAdvanceAcknowledgement();setCustomizeStep('name');",
        "furthestCustomizeStep=0;setCustomizeStep('name');")
replace("  resetEmptyDecorAdvanceAcknowledgement();\n", "")
# There are two inline step-reset call sites, one above and one for a new cart item.
replace("currentCartIndex=-1;furthestCustomizeStep=0;resetEmptyDecorAdvanceAcknowledgement();",
        "currentCartIndex=-1;furthestCustomizeStep=0;")
substitute(r"  const side=step==='decor-front'\?'front':step==='decor-back'\?'back':'';\n  if\(side&&state\.decorItems.*?\n  \}\n", "")

replace('id="customClearDecorBtn" hidden>清空装饰', 'id="customClearDecorBtn" hidden>恢复默认配饰')
replace("clear.hidden=!['decor-front','decor-back'].includes(currentBuilderTab());",
        "clear.hidden=currentBuilderTab()!=='decor-back'||state.designVersion!==INCLUDED_BACK_CHARMS_VERSION;")
substitute(r"const customClearDecorBtn=document\.getElementById\('customClearDecorBtn'\);if.*?\n",
           """const customClearDecorBtn=document.getElementById('customClearDecorBtn');
customClearDecorBtn?.addEventListener('click',()=>{
  if(currentBuilderTab()!=='decor-back'||state.designVersion!==INCLUDED_BACK_CHARMS_VERSION)return;
  state.decorItems.back=defaultBackCharms(decorColourOptions()[0]);
  applySideDecorColour('back',decorColourOptions()[0]);
  state.selectedDecorId=null;
  commitCurrentDesign();renderAll();
});
""")

substitute(r"function renderFrontSlotPage\(host,side='front'\)\{.*?  host.innerHTML=.*?<div class=\"front-slot-grid\">\$\{slotsForSide\(side\)\.map\(pos=>\{",
           """function renderBackCharmPage(host){
  const side='back',colour=sideDecorColour(side);
  const modern=state.designVersion===INCLUDED_BACK_CHARMS_VERSION;
  const note=modern?'背面六个配饰已包括，可更换每个位置的款式。':'此订单沿用原有配饰价格。';
  host.innerHTML=`<div class="front-slot-shell"><p class="front-slot-price-note">${note}</p><fieldset id="backAccessoriesFields" aria-label="背面配饰位置选择" disabled>${decorColorChoices(side,colour)}<div class="front-slot-grid">${BACK_DECOR_SLOTS.map(pos=>{""")
replace("}).join('')}</div>${side==='back'?'</fieldset>':''}</div>`;", "}).join('')}</div></fieldset></div>`;")
replace("    if(!selected)window.tsunAccessorySound?.play();\n    setFrontSlot(Number(charmSlot),selected?'':charmKey,side);",
        "    if(selected)return;\n    window.tsunAccessorySound?.play();\n    setBackCharm(Number(charmSlot),charmKey);")
replace("function renderDecorCards(side){\n  const host=document.getElementById(side==='front'?'decorGridFront':'decorGridBack');",
        "function renderBackCharmCards(){\n  const host=document.getElementById('decorGridBack');")
replace("  const key=JSON.stringify([side,state.baseVariant,state.decorSideColours[side],state.decorItems[side]]);",
        "  const key=JSON.stringify([state.designVersion,state.baseVariant,state.decorSideColours.back,state.decorItems.back]);")
replace("  renderFrontSlotPage(host,side);decorRenderKeys.set(host,key);",
        "  renderBackCharmPage(host);decorRenderKeys.set(host,key);")
replace("  renderDecorCards('front');\n  renderDecorCards('back');", "  renderBackCharmCards();")

substitute(r'function calculateOrderPricing\(items\)\{.*?\n\}\n', """function calculateOrderPricing(items){
  const safeItems=Array.isArray(items)&&items.length?items:[captureTagDesign()];
  const details=safeItems.map((item,index)=>{
    const decorCount=designDecorCount(item);
    const billableDecorCount=item.designVersion===INCLUDED_BACK_CHARMS_VERSION?0:decorCount;
    const decorSubtotal=billableDecorCount*DECOR_UNIT_PRICE;
    return {index:index+1,petName:item.petName||'Lucky',basePrice:TAG_PROMO_PRICE,decorCount,billableDecorCount,decorSubtotal,itemTotal:TAG_PROMO_PRICE+decorSubtotal};
  });
  const itemCount=details.length,decorCount=details.reduce((sum,item)=>sum+item.decorCount,0);
  const billableDecorCount=details.reduce((sum,item)=>sum+item.billableDecorCount,0);
  const originalSubtotal=itemCount*TAG_ORIGINAL_PRICE,baseSubtotal=itemCount*TAG_PROMO_PRICE,decorSubtotal=billableDecorCount*DECOR_UNIT_PRICE;
  return {currency:'HKD',originalUnitPrice:TAG_ORIGINAL_PRICE,promoUnitPrice:TAG_PROMO_PRICE,decorUnitPrice:DECOR_UNIT_PRICE,itemCount,decorCount,billableDecorCount,originalSubtotal,baseSubtotal,decorSubtotal,discount:originalSubtotal-baseSubtotal,total:baseSubtotal+decorSubtotal,details};
}
""")
replace('id="priceDecorLabel">装饰 0 枚 × HK$3', 'id="priceDecorLabel" translate="no">')
replace('id="priceDecorSubtotal">HK$0', 'id="priceDecorSubtotal" translate="no">HK$0')
replace("  if(decorLabel)decorLabel.textContent=`装饰 ${pricing.decorCount} 枚 × ${money(pricing.decorUnitPrice)}`;",
        """  const included=pricing.decorCount-pricing.billableDecorCount;
  if(decorLabel){
    const includedLabel=included?paymentRecoveryCopy(`背面配飾 ${included} 枚已包括`,`${included} back charms included`):'';
    const paidLabel=pricing.billableDecorCount?paymentRecoveryCopy(`裝飾 ${pricing.billableDecorCount} 枚`,`${pricing.billableDecorCount} charms`)+` × ${money(pricing.decorUnitPrice)}`:'';
    decorLabel.textContent=[includedLabel,paidLabel].filter(Boolean).join(' · ')||paymentRecoveryCopy('配飾','Charms');
  }""")
replace("  if(saving)saving.textContent=`狗牌限时优惠共减 ${money(pricing.discount)}（装饰按实际选择计费）`;",
        "  if(saving)saving.textContent=paymentRecoveryCopy('狗牌限時優惠共減 ','Tag discount ')+money(pricing.discount);")
replace("function beginPayment(){",
        """window.addEventListener('tsun-language-change',()=>{
  if(currentOrder&&document.querySelector('#confirm.active,#checkout.active'))renderPaymentOrder(currentOrder);
});
function beginPayment(){""")

replace('/assets/tsun-payment-method-choice.js?v=4','/assets/tsun-payment-method-choice.js?v=5')

locale_match = re.search(r'(<script type="application/json" id="tsun-locale-data">)(.*?)(</script>)', source, re.S)
if not locale_match:
    raise SystemExit("Storefront locale data missing")
locale_data = json.loads(locale_match[2])
for zh, en, traditional in (
    ("背面六个配饰已包括，可更换每个位置的款式。", "Six back charms are included. Choose a style for each position.", "背面六個配飾已包括，可更換每個位置的款式。"),
    ("此订单沿用原有配饰价格。", "The original charm prices apply to this order.", "此訂單沿用原有配飾價格。"),
    ("恢复默认配饰", "Reset charms", "恢復預設配飾"),
):
    locale_data["en"][zh] = en
    locale_data["zh"][zh] = traditional
replace(locale_match[0], locale_match[1] + json.dumps(locale_data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c") + locale_match[3])

path.write_text(source, encoding="utf-8")
print("Included back charms and classic contact type for the four-step builder.")
