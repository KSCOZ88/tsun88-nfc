#!/usr/bin/env python3
"""Share the NFC greeting and fit every portrait to its tag."""
import base64
import hashlib
import json
import re
from pathlib import Path

storefront = Path("index.html")
profile = Path("lucky88.html")
source = storefront.read_text(encoding="utf-8")


def replace(before, after):
    global source
    if source.count(before) != 1:
        raise SystemExit(f"Unexpected storefront anchor: {before[:110]}")
    source = source.replace(before, after, 1)


def section(start, end):
    first = source.index(start)
    return source[first:source.index(end, first)]


def replace_in_section(start, end, before, after):
    part = section(start, end)
    if part.count(before) != 1:
        raise SystemExit(f"Unexpected portrait drawing anchor in {start}: {before[:100]}")
    replace(part, part.replace(before, after, 1))


replace(
    section("function decorColourOptions(", "function sideDecorColour("),
    """const CHARM_COLOURS=['#f5ca24','#e886b4'];
function decorColourOptions(variant=state.baseVariant){
  return CHARM_COLOURS.filter(hex=>hex!==decorBoardPalette(variant).primary);
}
""",
)
replace(
    """    <div class="decor-color-row" role="group" aria-labelledby="charm-colour-${side}">${decorColourOptions().map(hex=>
      `<button type="button" class="decor-color-btn" data-decor-color="${hex}" aria-pressed="${colour===hex}"><i style="background:${hex}" aria-hidden="true"></i>${DECOR_BAND_LABELS[hex]}</button>`
    ).join('')}</div>""",
    """    <div class="decor-color-row" role="group" aria-labelledby="charm-colour-${side}">${CHARM_COLOURS.map(hex=>
      `<button type="button" class="decor-color-btn" data-decor-color="${hex}" aria-pressed="${colour===hex}"${decorColourOptions().includes(hex)?'':' disabled'}><i style="background:${hex}" aria-hidden="true"></i>${DECOR_BAND_LABELS[hex]}</button>`
    ).join('')}</div>""",
)
replace(
    """    const color=button.dataset.decorColor;
    if(button.getAttribute('aria-pressed')==='true')return;""",
    """    const color=button.dataset.decorColor;
    if(button.disabled||button.getAttribute('aria-pressed')==='true')return;""",
)
replace(
    ".side-charm-colours .decor-color-btn{min-height:44px}",
    """.side-charm-colours .decor-color-btn{min-height:44px}
.side-charm-colours .decor-color-btn:disabled{opacity:.45;cursor:default;box-shadow:none}""",
)

# One contour fit for every breed, coat and board size.
# The suffix identifies the original image. Each replacement preserves every
# pixel of the dog's head and removes only detached flecks in the empty margin.
clean_portraits = {
    path.stem.rsplit("-", 1)[1]: path
    for path in Path("scripts/clean-portraits").glob("*.webp")
}


def clean_portrait(match):
    original = base64.b64decode(match[1], validate=True)
    path = clean_portraits.get(hashlib.sha256(original).hexdigest()[:24])
    if path is None:
        return match[0]
    return "data:image/webp;base64," + base64.b64encode(path.read_bytes()).decode("ascii")


source = re.sub(r"data:image/webp;base64,([a-zA-Z0-9+/=]+)", clean_portrait, source)
# Resolve data-URI originals in the standalone HTML as well as the hashed
# media URLs used by the published storefront.
data = Path("scripts/portrait-layouts.json").read_text(encoding="utf-8")
layouts = json.loads(data)
known = set(layouts["boards"]) | layouts["portraits"].keys()
inline_keys = {}
for match in re.finditer(r"data:image/(?:webp|jpeg|png);base64,([a-zA-Z0-9+/=]+)", source):
    uri = match[0]
    digest = hashlib.sha256(base64.b64decode(match[1])).hexdigest()[:24]
    if digest in known:
        middle = len(uri) // 2
        key = f"{len(uri)}:{uri[middle:middle+24]}:{uri[-24:]}"
        if inline_keys.setdefault(key, digest) != digest:
            raise SystemExit("Ambiguous standalone portrait asset")
replace(section("const portraitClearanceSizes=", "function mobilePortraitRows("),
        "const mobilePortraitRowCache=new Map();\n")
replace("function mobilePortraitRows(img){", "function mobilePortraitRows(img){\n  if(!img.complete||!img.naturalWidth)return [];")
replace_in_section(
    "function mobilePortraitRows(", "function portraitObjectOffset(",
    "let rows=mobilePortraitRowCache.get(img.src);if(rows)return rows;",
    "const cacheKey=portraitBoundsCacheKey(img.src);let rows=mobilePortraitRowCache.get(cacheKey);if(rows)return rows;",
)
replace_in_section(
    "function mobilePortraitRows(", "function portraitObjectOffset(",
    "ctx.drawImage(img,0,0,size,size);",
    "drawPortraitSource(ctx,img,0,0,size,size);",
)
replace_in_section(
    "function mobilePortraitRows(", "function portraitObjectOffset(",
    "mobilePortraitRowCache.set(img.src,rows);",
    "mobilePortraitRowCache.set(cacheKey,rows);",
)
layout_script = Path("scripts/apply-portrait-layout.js").read_text(encoding="utf-8")
layout_script = layout_script.replace("__MEASURED_TAG_LAYOUTS__", data.strip())
layout_script = layout_script.replace("__STANDALONE_ASSET_KEYS__", json.dumps(inline_keys))
replace(section("function portraitObjectOffset(", "portraitMobileMedia.addEventListener("), layout_script + "\n")
replace("Object.assign(current.canvas.style,{left:(r.left-b.left)",
        "Object.assign(current.canvas.style,{objectFit:current.img.style.objectFit,left:(r.left-b.left)")
# The same reviewed source bounds are applied to canvas exports, not only CSS.
# No source file is altered, and portraits without metadata keep the old draw.
replace_in_section(
    "async function captureEmailBoard(", "async function prepareEmailPreviews(",
    "ctx.drawImage(img,r.left-bounds.left+(r.width-width)/2,r.top-bounds.top+(r.height-height)/2,width,height);",
    "drawPortraitSource(ctx,img,r.left-bounds.left+(r.width-width)/2,r.top-bounds.top+(r.height-height)/2,width,height);",
)
replace_in_section(
    "async function dogPortraitBlob(", "function productionDecorSvg(",
    "sctx.drawImage(img,0,0,w,h);", "drawPortraitSource(sctx,img,0,0,w,h);",
)
replace_in_section(
    'function mouthShape(', 'function refresh(){\n    refreshFrame=0;',
    "ctx.drawImage(item.img,0,0,canvas.width,canvas.height);",
    "drawPortraitSource(ctx,item.img,0,0,canvas.width,canvas.height);",
)

# Keep circular NFC fits and demo book portraits in the same original canvas
# coordinates. Blob URLs used by the demo reader retain their catalogue key.
nfc_start, nfc_end = "function fitNfcCircularPortrait(", "function renderNfcSelectedPortrait("
replace_in_section(
    nfc_start, nfc_end,
    "image.classList.add('nfc-contained-avatar');",
    "image.classList.add('nfc-contained-avatar');\n  applyPortraitSourceClip(image,1);\n  const fitKey=portraitBoundsCacheKey(src);",
)
for before, after in (
    ("image.nfcPortraitFitSource===src", "image.nfcPortraitFitSource===fitKey"),
    ("image.nfcPortraitFitSource=src;", "image.nfcPortraitFitSource=fitKey;"),
    ("nfcPortraitFitCache.has(src)", "nfcPortraitFitCache.has(fitKey)"),
    ("nfcPortraitFitCache.set(src,", "nfcPortraitFitCache.set(fitKey,"),
    ("nfcPortraitFitCache.get(src)", "nfcPortraitFitCache.get(fitKey)"),
    ("image.nfcPortraitFitSource!==src", "image.nfcPortraitFitSource!==fitKey"),
    ("ctx.drawImage(sample,0,0,canvas.width,canvas.height);", "drawPortraitSource(ctx,sample,0,0,canvas.width,canvas.height);"),
):
    replace_in_section(nfc_start, nfc_end, before, after)
replace_in_section(
    "function sharedPortrait(", "window.addEventListener('pagehide',event=>{if(!event.persisted)portraitURLs",
    "portraitCache.set(source,url);return url;",
    "registerPortraitSourceAlias(url,source);portraitCache.set(source,url);return url;",
)
replace_in_section(
    "function fitPortrait(image,fit){", "const entries=keys.map(",
    "image.style.objectFit='contain';",
    "image.style.objectFit='contain';\n      applyPortraitSourceClip(image,1);",
)
replace("async function dogPortraitBlob(){",
        "async function dogPortraitBlob(){\n  const baseSrc=currentBaseVariant().front,charms=state.decorItems.front.map(({x,y})=>({x:Number(x),y:Number(y)}));")
replace(
    "const out=document.createElement('canvas');out.width=maxX-minX+1;out.height=maxY-minY+1;out.getContext('2d').drawImage(source,minX,minY,out.width,out.height,0,0,out.width,out.height);return canvasBlob(out);",
    """const cropWidth=maxX-minX+1,cropHeight=maxY-minY+1;
  const out=document.createElement('canvas');
  out.width=Math.round(cropWidth*await printPortraitWidthRatio(img,baseSrc,charms));out.height=cropHeight;
  out.getContext('2d').drawImage(source,minX,minY,cropWidth,cropHeight,0,0,out.width,out.height);
  return canvasBlob(out);""",
)
replace(section("const portraitBottomContours=", "window.addEventListener('resize',()=>document.querySelectorAll('.page:not(#home) .board-dog')"),
        Path("scripts/fit-tag-portrait.js").read_text(encoding="utf-8") + "\n")
replace("if(side==='front'&&dog&&dog.dataset.frontDecor!==reserved)", "if(side==='front'&&dog)")
replace(
    """  const result={top,end,left:left+margin,right:right-margin,cx:(left+right)/2,cy:(top[175]+end[175])/2,visualCy:weightedY/area};""",
    """  const logoBottom=new Int16Array(W).fill(-1),body=at(175,187);
  for(let x=35;x<315;x++){
    for(let y=133;y>=52;y--){
      const i=at(x,y);
      if(data[i+3]>160&&Math.abs(data[i]-data[body])+Math.abs(data[i+1]-data[body+1])+Math.abs(data[i+2]-data[body+2])>45){
        for(let column=x-2;column<=x+2;column++)logoBottom[column]=Math.max(logoBottom[column],y);
        break;
      }
    }
  }
  const result={top,end,logoBottom,left:left+margin,right:right-margin,cx:(left+right)/2,cy:(top[175]+end[175])/2,visualCy:weightedY/area};""",
)
replace(
    """    await nfcPhotoTask;
    if(!validateNfcProfile())return;
    if(!confirmed||!hasConfirmedNfcPreview()){requestNfcPreview();return;}""",
    """    if(!confirmed){
      // Next is disabled while a photo loads. Open the greeting in the tap handler.
      if(validateNfcProfile())requestNfcPreview();
      return;
    }
    await nfcPhotoTask;
    if(!validateNfcProfile())return;
    if(!hasConfirmedNfcPreview()){requestNfcPreview();return;}""",
)
replace(
    """function mount({root,avatar,petName='',dialog=null,photoUrl=''}){""",
    """function mount({root,avatar,petName='',dialog=null,photoUrl='',language=''}){""",
)
replace(
    """    const pet=String(petName||'').trim()||'狗狗',phrase='I love you';""",
    """    const pet=String(petName||'').trim()||'狗狗',phrase='I love you';
    const en=language==='en',hant=language==='zh-Hant';
    const copy=(english,traditional,simplified=traditional)=>en?english:hant?traditional:simplified;
    const listen=copy('Tap to hear ♡','點我聽一句 ♡','点我听一句 ♡');
    const replay=copy('Listen again ♡','再聽一句 ♡','再听一句 ♡');
    const pause=copy('Pause greeting','暫停問候','暂停问候');""",
)
replace(
    """      box.dataset.playing=String(next==='playing');button.textContent=active?'暂停问候':next==='blocked'?'点我听一句 ♡':'再听一句 ♡';
      button.setAttribute('aria-pressed',String(active));avatar.setAttribute('aria-label',(active?'暂停':'播放')+pet+'的问候');status.textContent=message;
      if(overlay)overlay.querySelector('.tsun-intro-action').textContent=active?'暂停问候':'点我听一句 ♡';""",
    """      box.dataset.playing=String(next==='playing');button.textContent=active?pause:next==='blocked'?listen:replay;
      button.setAttribute('aria-pressed',String(active));
      avatar.setAttribute('aria-label',copy((active?'Pause ':'Play ')+pet+"'s greeting",(active?'暫停':'播放')+pet+'的問候',(active?'暂停':'播放')+pet+'的问候'));
      status.textContent=message;
      if(overlay)overlay.querySelector('.tsun-intro-action').textContent=active?pause:listen;""",
)
replace(
    """      overlay.querySelector('strong').textContent=lyric.textContent;""",
    """      overlay.querySelector('strong').textContent=lyric.textContent;
      overlay.querySelector('.tsun-intro-skip').textContent=copy('View profile ↘','查看檔案 ↘','查看档案 ↘');""",
)
replace("""ui('done','送给最喜欢的你 ♡');""", """ui('done',copy('For my favourite person ♡','送給最喜歡的你 ♡','送给最喜欢的你 ♡'));""")
replace("""ui('ready','轻点头像，再听一次');""", """ui('ready',copy('Tap the portrait to listen again','輕點頭像，再聽一次','轻点头像，再听一次'));""")
replace("""ui('blocked','轻点头像，听我说给你听');""", """ui('blocked');""")
replace(
    """    current=api;play();return api;""",
    """    current=api;
    caption(phrase);ui('blocked');
    play();
    return api;""",
)

# Reuse the storefront greeting but omit the unused name recordings and image
# inference code from the lightweight public profile document.
parts = ["tsun-pet-greeting-styles", "tsun-pet-voice-assets"]
shared = [re.search(fr'<(?:style|script) id="{name}"[\s\S]*?</(?:style|script)>', source).group() for name in parts]
plain = json.loads(shared[1].split(">", 1)[1].removesuffix("</script>"))["plain"]
shared[1] = '<script id="tsun-pet-voice-assets" type="application/json">' + json.dumps({"plain": plain}) + "</script>"
greeting = section("/* A shared, name-free greeting;", "</script>")
shared.append('<script id="tsun-public-greeting-controller">\n' + greeting + "</script>")

public = profile.read_text(encoding="utf-8")
public = public.replace("</head>", "\n".join(shared) + "\n</head>", 1)
before = """  delete document.documentElement.dataset.loadingProfile;
}
async function loadLockedProfile()"""
after = """  delete document.documentElement.dataset.loadingProfile;
  mountProfileGreeting(name,language);
}
function mountProfileGreeting(name,language){
  const root=document.querySelector('.hero');
  window.TsunPetGreeting.mount({root,avatar:root.querySelector('.avatar'),petName:name,language});
}
async function loadLockedProfile()"""
if public.count(before) != 1:
    raise SystemExit("Unexpected public profile greeting anchor")
public = public.replace(before, after, 1)
public = public.replace(
    """    if (namedProfile) showStatus(profileCopy['zh-Hant'].missing);
    return;""",
    """    if (namedProfile) showStatus(profileCopy['zh-Hant'].missing);
    else if(location.pathname!=='/merchant-profile')mountProfileGreeting('Lucky','zh-Hant');
    return;""",
    1,
)
storefront.write_text(source, encoding="utf-8")
profile.write_text(public, encoding="utf-8")
