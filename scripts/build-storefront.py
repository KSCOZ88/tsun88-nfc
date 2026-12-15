#!/usr/bin/env python3
"""Publish the assembled site with cacheable media separate from the HTML."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import shutil

from build_custom_pet_tags import build_product_pages
from whatsapp_support import CHAT_APP_URL, CHAT_BUTTON, CHAT_STYLE, PAYMENT_HELP

output = Path("dist")
media = output / "assets" / "store-media"
media.mkdir(parents=True, exist_ok=True)
shutil.copytree("assets", output / "assets", dirs_exist_ok=True)
shutil.copyfile("node_modules/jsfeat/build/jsfeat-min.js", output / "assets/dog-face/jsfeat-min.js")
shutil.copyfile("node_modules/jsfeat/LICENSE", output / "assets/dog-face/jsfeat-LICENSE.txt")
for pattern in ("*.html", "policies.css", "policies.js", "fps-qr.jpeg", "favicon.ico", "robots.txt", "sitemap.xml"):
    for file in Path(".").glob(pattern):
        shutil.copy2(file, output / file.name)

# Use the same Chinese selector label on mobile, desktop and merchant pages.
for path in output.glob("*.html"):
    html = path.read_text(encoding="utf-8")
    labelled = re.sub(r'(aria-label=")繁體中文(")|(?<=>)繁體(?:中文)?(?=</(?:span|button)>)',
                      lambda m: 'aria-label="中文"' if m[1] else '中文', html)
    if labelled != html:
        path.write_text(labelled, encoding="utf-8")

merchant_script = output / "assets" / "tsun-merchant-portal.js"
merchant_script.write_text(merchant_script.read_text(encoding="utf-8").replace(
    "language.textContent = local('English', '繁體中文')",
    "language.textContent = local('English', '中文')"), encoding="utf-8")

suffixes = {
    "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png",
    "audio/mpeg": "mp3", "video/mp4": "mp4", "font/woff2": "woff2",
}
data_uri = re.compile(r"data:(" + "|".join(suffixes) + r");base64,([a-zA-Z0-9+/=]+)")
voice_pcm = re.compile(r'"pcm":"([a-zA-Z0-9+/=]+)"')


def media_url(encoded, suffix):
    content = base64.b64decode(encoded, validate=True)
    file = media / (hashlib.sha256(content).hexdigest()[:24] + "." + suffix)
    if not file.exists():
        file.write_bytes(content)
    return "/assets/store-media/" + file.name


def replace_once(source, old, new):
    if source.count(old) != 1:
        raise SystemExit(f"Storefront build anchor missing or ambiguous: {old[:100]}")
    return source.replace(old, new, 1)


path = output / "index.html"
page = path.read_text(encoding="utf-8")
# The book contains a two-bark effect for Riley, the Sheltie. Isolate
# the first bark at the silent gap. The customizer schedules two barks.
def install_breed_voices(html):
    book, _ = json.JSONDecoder().raw_decode(html.split("    const voices=", 1)[1])
    riley = book["Riley"]
    clip = base64.b64decode(riley["pcm"], validate=True)
    if hashlib.sha256(clip).hexdigest()[:24] != "589d15ecd41eb12ca41a292f" or riley["rate"] != 24000:
        raise SystemExit("Review Riley's bark boundaries after changing the book audio")
    start = html.index('>', html.index('<script id="tsun-breed-voices"')) + 1
    voices, length = json.JSONDecoder().raw_decode(html[start:])
    voices["sheltie"] = dict(
        pcm=base64.b64encode(clip[:2 * 5040]).decode("ascii"), rate=24000,
        gap=0.126, secondRate=1.045, kind="stylized", name="喜乐蒂",
        source="GeneralUser GS v2.0.3 — Riley book effect, first bark")
    catalogue = html.split("const breedCatalog=[", 1)[1].split("];", 1)[0]
    keys = set(re.findall(r"key:'([a-z-]+)'", catalogue))
    if keys != voices.keys():
        raise SystemExit(f"Breed audio catalogue mismatch: {keys ^ voices.keys()}")
    samples = {base64.b64decode(v["pcm"], validate=True) for v in voices.values()}
    if len(samples) != len(keys) or any(not any(v) or len(v) % 2 for v in samples):
        raise SystemExit("Each breed needs distinct non-silent PCM")
    data = json.dumps(voices, ensure_ascii=False, separators=(",", ":"))
    html = html[:start] + data + html[start + length:]
    # Keep bilingual disclosures in the preview, outside exported tag artwork.
    kinds = {key: v["kind"] for key, v in voices.items()}
    html = replace_once(html, 'function renderVisibleBoard(el,side){', """
const barkKinds = """ + json.dumps(kinds) + """;
function renderVisibleBoard(el,side){
  if(el?.id==='builderPreview'){
    const note=document.getElementById('barkNotice');
    const key=state.selectedBreedKey;
    const kind=side==='front' && portraitChosen && barkKinds[key];
    if(note){
      const simulated=kind==='stylized', family=kind==='family-recording';
      note.hidden=!(simulated||family);
      const collie=key==='rough-collie';
      note.firstElementChild.textContent=simulated?'Simulated bark':collie?'Collie recording':'Schnauzer recording';
      note.lastElementChild.textContent=simulated?'模擬叫聲':collie?'柯利犬錄音':'雪納瑞錄音';
    }
  }""")
    html = replace_once(html, '<div class="stage-box"><div id="decorScene"',
        '<span id="barkNotice" role="status" hidden><span lang="en"></span><span lang="zh-Hant"></span></span>'
        '<div class="stage-box"><div id="decorScene"')
    html = replace_once(html, "</head>", """<style>
#barkNotice{display:block;color:#365f70;font-size:13px;font-weight:700;margin:6px 0}
#barkNotice[hidden],html:lang(en) #barkNotice [lang="zh-Hant"],html:lang(zh) #barkNotice [lang="en"]{display:none}
@media(max-width:760px){
 #barkNotice{grid-column:2;grid-row:2;align-self:center;font-size:12px;margin:0}
 #customize.mobile-preview-expanded #barkNotice{grid-column:1/3;grid-row:3;text-align:center}
}
</style></head>""")
    html = replace_once(html, "const voice=voices[name]||voices.Labo;", "const voice=voices[name];")
    html = replace_once(html, "state.selectedBreedKey||'native-medium',start", "state.selectedBreedKey,start")
    return replace_once(html,
        "const key=breed==='__reveal'?'__reveal':Object.hasOwn(voices,breed)?breed:'native-medium';",
        "const key=breed; if(key!=='__reveal'&&!Object.hasOwn(voices,key)){failed();return;}")


page = install_breed_voices(page)
credits_path = output / "audio-credits.html"
credits = credits_path.read_text(encoding="utf-8")
for before, after in [
    ("The remaining 11 options", "The remaining 12 options"),
    ("Old English Sheepdog and Bernese Mountain Dog.", "Old English Sheepdog, Bernese Mountain Dog and Shetland Sheepdog."),
    ("其餘 11 個選項", "其餘 12 個選項"),
    ("古牧、伯恩山。", "古牧、伯恩山、喜樂蒂牧羊犬。"),
]:
    credits = replace_once(credits, before, after)
credits_path.write_text(credits, encoding="utf-8")

# Standalone SVG exports use these masks as inline images. Browsers disallow
# network requests from an SVG opened as an image for canvas export.
decor = re.search(r"const DECOR_ASSETS=\{[^\n]+\};", page)
if not decor:
    raise SystemExit("Decoration assets missing")
page = (data_uri.sub(lambda m: media_url(m[2], suffixes[m[1]]), page[:decor.start()])
        + decor[0] + data_uri.sub(lambda m: media_url(m[2], suffixes[m[1]]), page[decor.end():]))
page = voice_pcm.sub(lambda m: '"pcmUrl":"' + media_url(m[1], "pcm") + '"', page)
page = replace_once(page, "// The embedded PCM keeps the downloaded HTML fully self-contained.",
                    "// Download each dog's voice when it is played.")

# Resume Web Audio in the original click handler, then load the selected clip.
# Recheck the ticket after the request so rapid taps never replay a stale clip.
page = replace_once(page, "function sampleFor(name){", "async function sampleFor(name){")
page = replace_once(page, "const bytes=atob(voice.pcm),frames=bytes.length/2;",
                    "const bytes=await loadVoicePcm(voice.pcmUrl),frames=bytes.length/2;")
page = replace_once(page, "function speak(dog,ticket){", "async function speak(dog,ticket){")
page = replace_once(page, "source.buffer=sampleFor(dog.name);", "source.buffer=sample;")
page = replace_once(page, "      const source=context.createBufferSource(),gain=context.createGain();",
                    """      const sample=await sampleFor(dog.name);
      if(ticket!==serial||!enabled||document.hidden||context.state!=='running')return;
      const source=context.createBufferSource(),gain=context.createGain();""")
page = replace_once(page, "else speak(dog,ticket);", "else speak(dog,ticket).catch(()=>{});")
page = replace_once(page, "function begin(){\n      if(ticket!==serial||document.hidden)return;",
                    "async function begin(){\n      if(ticket!==serial||document.hidden)return;")
page = replace_once(page, "const bytes=atob(voice.pcm);",
                    """const bytes=await loadVoicePcm(voice.pcmUrl);
          if(ticket!==serial||document.hidden||context.state!=='running')return;""")
page = replace_once(page, "// Recordings are embedded; no network request or image decoding delays a click.",
                    "// Download only the requested recording and reuse its decoded audio buffer.")
page = replace_once(page, "catch(_){stop();onStart({...fallback,audible:false});}",
                    "catch(_){if(ticket===serial){stop();onStart({...fallback,audible:false});}}")
page = re.sub(r"bytes\.charCodeAt\((i\*2(?:\+1)?)\)", r"bytes[\1]", page)
page = replace_once(page, "</head>", """<script>
async function loadVoicePcm(url){
  const response=await fetch(url);
  if(!response.ok)throw new Error('Voice audio unavailable');
  return new Uint8Array(await response.arrayBuffer());
}
</script>
</head>""")
page = replace_once(page, "const data=sceneAssets[field],mime=data.slice(5,data.indexOf(';'));",
                    """const data=sceneAssets[field];
    if(!data.startsWith('data:'))return data;
    const mime=data.slice(5,data.indexOf(';'));""")
preview = os.environ.get("VERCEL_ENV") == "preview"
if preview:
    profile_page = output / "lucky88.html"
    profile_page.write_text(replace_once(profile_page.read_text(), "</head>",
        '<meta name="scan-test-profile" content="Lucky"></head>'), encoding="utf-8")

def build_homepage(page):
    # Keep the showcase and demo profile book on the same refreshed portraits
    # used by the designer. Size from the shared measured silhouette catalogue.
    profile_updates = json.loads(Path("scripts/refreshed-home-profiles.json").read_text(encoding="utf-8"))
    config_start = page.index("  const configs=") + len("  const configs=")
    profiles, config_length = json.JSONDecoder().raw_decode(page[config_start:])
    layouts = json.loads(Path("scripts/portrait-layouts.json").read_text(encoding="utf-8"))
    profile_fits = {}
    for profile in profiles:
        update = profile_updates.get(profile["base"])
        if not update:
            continue
        profile.update({key: update[key] for key in ("key", "color")})
        portrait = Path("scripts") / update.get("directory", "refreshed-portraits") / update["file"]
        portrait_key = hashlib.sha256(portrait.read_bytes()).hexdigest()[:24]
        placement = layouts["portraits"].get(portrait_key)
        if not placement:
            raise SystemExit(f"Measure the refreshed portrait before building: {portrait.name}")
        profile["imageBox"] = placement["poses"][placement["masks"][0]]
        profile_fits[profile["name"]] = update["profileFit"]
    page = (page[:config_start] + json.dumps(profiles, ensure_ascii=False) + page[config_start + config_length:])
    fit_start = page.index("const portraitFits=") + len("const portraitFits=")
    fits, fit_length = json.JSONDecoder().raw_decode(page[fit_start:])
    fits.update(profile_fits)
    page = page[:fit_start] + json.dumps(fits, separators=(",", ":")) + page[fit_start + fit_length:]
    feedback = Path("scripts/home-feedback-preview.html").read_text(encoding="utf-8")
    dialog = Path("scripts/home-feedback-dialog.html").read_text(encoding="utf-8")
    wave_renderer = Path("scripts/home-wave-portraits.js").read_text(encoding="utf-8")
    catalogue = json.loads(Path("scripts/home-wave-catalogue.json").read_text(encoding="utf-8"))
    opening_art = json.loads(Path("scripts/home-wave-opening.json").read_text(encoding="utf-8"))
    # Reviewed against the rendered fur colours on the face area of each board.
    # The contrasting name band and the black portrait outline are not backdrops.
    portrait_backdrops = catalogue.pop("portraitBackdrops")
    for key, tile in catalogue["tiles"].items():
        if tile["primary"] == tile["accent"]:
            raise SystemExit(f"Choose two different board colours for {key}")
        if tile["primary"] not in portrait_backdrops.get(tile["profileBase"], []):
            raise SystemExit(f"Portrait and board colours need review for {key}")
    # Both visible board layers count, including body-to-band comparisons.
    similar_swatches = {
        frozenset(("#e83328", "#e886b4")),  # red, pink
        frozenset(("#e83328", "#f39820")),  # red, orange
        frozenset(("#f39820", "#f5ca24")),  # orange, yellow
        frozenset(("#ffffff", "#dcdddd")),  # white, light grey
        frozenset(("#16ae67", "#26a7e1")),  # green, blue
    }
    design_count = len(catalogue["tiles"])
    rows = catalogue["rows"]
    all_cards = [key for row in rows for key in row]
    if (len(rows) != 2 or any(len(row) < 8 for row in rows)
            or len(all_cards) != design_count or set(all_cards) != set(catalogue["tiles"])):
        raise SystemExit("Distribute all showcase designs between the two rows exactly once")

    # Use the same profile records as the renderer for the visible name and avatar.
    intro = page.split('<script id="tsun88-intro-controller">', 1)[1]
    profiles, _ = json.JSONDecoder().raw_decode(intro.split("  const configs=", 1)[1])
    profiles_by_base = {profile["base"]: profile for profile in profiles}
    # Both belts can be dragged independently, so each breed belongs to one belt.
    # Keep an entire viewport distinct even when it straddles the end of the row.
    visible_limit = 12
    catalogue["visibleLimit"] = visible_limit
    names_seen, breeds_seen = set(), set()
    for row in rows:
        dogs = [profiles_by_base[catalogue["tiles"][key]["profileBase"]] for key in row]
        names = {dog["name"].strip().casefold() for dog in dogs}
        breeds = [dog["key"] for dog in dogs]
        if names_seen & names or breeds_seen.intersection(breeds):
            raise SystemExit("A dog name or breed appears in both carousel rows")
        names_seen.update(names)
        breeds_seen.update(breeds)
        for start in range(len(dogs)):
            window = [dogs[(start + offset) % len(dogs)] for offset in range(visible_limit)]
            if (len({dog["key"] for dog in window}) < visible_limit
                    or len({dog["name"].strip().casefold() for dog in window}) < visible_limit):
                raise SystemExit(f"Repeated dog name or breed in carousel window starting at {row[start]}")
        for i, key in enumerate(row):
            next_key = row[(i + 1) % len(row)]
            left, right = catalogue["tiles"][key], catalogue["tiles"][next_key]
            for a in (left["primary"], left["accent"]):
                for b in (right["primary"], right["accent"]):
                    if a == b or frozenset((a, b)) in similar_swatches:
                        raise SystemExit(f"Adjacent carousel boards {key} and {next_key} have overlapping colours: {a}, {b}")
        if not set(row[:8]).issubset(opening_art):
            raise SystemExit("The opening artwork is incomplete")
        coats = [catalogue["tiles"][key]["coatTone"] for key in row]
        opening_coats = coats[:8]
        if (opening_coats.count("warm") < 6 or set(opening_coats) - {"warm", "light"}
                or "dark" in coats[:10]):
            raise SystemExit("The opening should feature warm and light portraits")
        dark_positions = [i for i, coat in enumerate(coats) if coat == "dark"]
        if len(dark_positions) > 3 or any(
            coats[(i + step) % len(row)] == "dark"
            for i in dark_positions for step in range(1, 6)
        ):
            raise SystemExit("Dark portraits must be occasional and spaced apart")
    for key, tile in catalogue["tiles"].items():
        asset = Path("assets/home-wave") / (key + ".webp")
        revision = hashlib.sha256(asset.read_bytes()).hexdigest()[:12]
        tile["src"] = "/" + asset.as_posix() + "?v=" + revision
        if key in opening_art:
            tile["opening"] = "data:image/webp;base64," + opening_art[key]
    # Desktop requests its larger opening tiles as soon as the head is parsed.
    first_tiles = dict.fromkeys(key for row in catalogue["rows"] for key in row[:9])
    preload = [f'<link rel="preload" as="image" href="{catalogue["tiles"][key]["src"]}" '
               'media="(min-width:761px)">' for key in first_tiles]
    page = replace_once(page, "<head>", "<head>\n" + "\n".join(preload))
    wave_renderer = replace_once(wave_renderer, "__WAVE_CATALOGUE__",
                                 json.dumps(catalogue, separators=(",", ":")))
    # The new ready-to-display artwork replaces the legacy 49 thumbnails.
    start = page.index("  const image=(href,x,y,w,h)=>", page.index('<script id="tsun88-intro-controller">'))
    end = page.index("  const wavePools=[[],[]];", start)
    page = page[:start] + wave_renderer + "\n" + page[end:]
    page = re.sub(r'<script id="tsun-wave-raster-art"[^>]*>[^<]*</script>', "", page, count=1)
    page = re.sub(r'  const names=\[\{"d":"[^\n]*\];\n', "", page, count=1)
    page = replace_once(page, "img.decoding='async';el.append(img);",
                        "img.decoding='sync';img.width=350;img.height=399;el.append(img);")
    page = replace_once(page, "if(slot.design!==design){",
                        "if(slot.design!==design || slot.compact!==metrics.compact){")
    page = replace_once(page, "const item=configs[design];slot.img.src=waveArtwork[design];",
                        "const item=waveDesigns[design];paintWaveArtwork(slot,item,metrics.compact);slot.compact=metrics.compact;")
    # The lower belt moves right. Reverse its entry order so the bright
    # opening progresses on both belts and manual dragging still wraps freely.
    page = replace_once(page, "lane?(index*17+13)%configs.length:index",
                        "waveRows[lane][lane ? (count - 1 - index + rowLength) % rowLength : index]")
    # The photographed mobile layout shows a 20%-wide artwork canvas per tag.
    # Cap the whole tile here so its portrait, lettering and swipe bounds scale together.
    page = replace_once(page, "const fit=Math.min(1,laneHeight/(cardHeight+waveRange));",
                        "const fit=Math.min(1, width * 0.20 / cardWidth, laneHeight / (cardHeight + waveRange));")
    # The renderer includes 24 px of overscan on each edge. Increase spacing only
    # when an ultrawide or shallow viewport would expose more than a checked window.
    page = replace_once(page, "cardHeight,cardGap,compact,",
                        "cardHeight,cardGap:Math.max(cardGap, (width + cardWidth + 49) / waveCatalogue.visibleLimit - cardWidth),compact,")
    page = replace_once(page, "overflow=step*2,loop=step*configs.length;", "overflow=step*2;")
    page = replace_once(page, "loop=step*configs.length;", "loop=step*waveRows[drag.lane].length;")
    page = replace_once(page, "const row=motionRows[lane],pool=wavePools[lane];",
                        "const row=motionRows[lane],pool=wavePools[lane],rowLength=waveRows[lane].length;")
    page = replace_once(page, "((order%configs.length)+configs.length)%configs.length",
                        "((order%rowLength)+rowLength)%rowLength")
    page = replace_once(page, "tagBase:item.base,tagBreed:item.key",
                        "tagBase:item.base,profileBase:item.profileBase,tagBreed:item.key")
    page = replace_once(page, "base:event.target.closest('.ts-wave-tag')?.dataset.tagBase",
                        "base:event.target.closest('.ts-wave-tag')?.dataset.profileBase")
    page = page.replace("49 款底板搭配不同狗狗与英文名字，上下两排连续波浪流动",
                        f"{design_count} 款配色搭配狗狗與名字，上下兩排輪播")
    page = page.replace("49 款底板搭配不同狗狗與英文名字，上下兩排連續波浪流動",
                        f"{design_count} 款配色搭配狗狗與名字，上下兩排輪播")
    page = page.replace("49 tag colours with different dogs and names in two flowing rows",
                        f"{design_count} tag colour combinations with dog portraits and names in two moving rows")
    page = page.replace("Two moving rows of pet tags. Swipe", f"{design_count} tag colour combinations in two moving rows. Swipe")
    page = page.replace("上下兩排狗牌，可分別左右滑動", f"{design_count} 款狗牌配色，上下兩排可分別左右滑動")
    heading = '<h1 id="tsunEnterTitle">DIY你的狗牌</h1>'
    page = replace_once(page, heading, (
        '<h1 id="tsunEnterTitle" translate="no">'
        '<span class="ts-start-en" lang="en">Personalize your pet tag</span>'
        '<span class="ts-start-zh" lang="zh-Hant">自訂寵物名牌</span></h1>'
    ))
    start_button = re.search(r'<button id="tsunEnterBtn"[^>]*>.*?</button>', page)
    if not start_button:
        raise SystemExit("Homepage customization button is missing")
    page = replace_once(page, start_button[0], start_button[0] + "\n" + feedback)
    # Route product links before either homepage can paint, even on a slow connection.
    entry = "const tsunHomeEntry = new URL(location.href);"
    page = replace_once(page, entry + "</script>", entry + """
const directTagDesign = tsunHomeEntry.searchParams.get('design') === 'pet-tag';
if (directTagDesign) document.documentElement.setAttribute('data-design-entry', '');
</script>
<style>html[data-design-entry] :is(#tsunEnterGate,#home){display:none!important}html[data-design-entry] #tsunEnterGate ~ .app{visibility:hidden}</style>""")
    page = replace_once(page, 'tsun-home-metadata.js?v=20261206-custom-pet-tags',
                        'tsun-home-metadata.js?v=direct-design-1')
    page = replace_once(page, "if(!MERCHANT_ORDER_MODE&&!PROFILE_PREVIEW_MODE&&!RESUME_AIRWALLEX_ON_STARTUP&&!RESUME_STRIPE_ON_STARTUP&&!paymentCheckoutVisible())go('home');",
                        """if(!MERCHANT_ORDER_MODE&&!PROFILE_PREVIEW_MODE&&!RESUME_AIRWALLEX_ON_STARTUP&&!RESUME_STRIPE_ON_STARTUP&&!paymentCheckoutVisible()){
  if (directTagDesign) resetHomeCustomization();
  go(directTagDesign ? 'name' : 'home');
}""")
    page = replace_once(page, "updateWaveButton();open();", """updateWaveButton();
  if (directTagDesign) {
    close();
    const language = tsunHomeEntry.searchParams.get('lang');
    if (language === 'en' || language === 'zh-Hant') TsunI18n.setLocale(language);
    TsunI18n.prepare(app);
    document.documentElement.removeAttribute('data-design-entry');
  } else {
    open();
    if (tsunHomeEntry.hash === '#tsunCustomPetTagInfo') ensureProfileLibrary();
  }""")
    # The gate is hidden for the designer, payment flow and merchant tools.
    announcement = '<div class="ts-journey-announcement" id="tsunJourneyAnnouncement"'
    page = replace_once(page, announcement, CHAT_BUTTON + "\n  " + announcement)
    paypal_panel = '<div class="payment-panel" id="paypalPaymentPanel"'
    chat_setup = Path("scripts/checkout-whatsapp.js").read_text(encoding="utf-8")
    page = replace_once(page, paypal_panel, PAYMENT_HELP + "\n<script>\n" + chat_setup + "</script>\n  " + paypal_panel)
    page = replace_once(page, "</head>", (
        ('<meta name="robots" content="noindex,nofollow">\n' if preview else '') +
        CHAT_STYLE + '\n' +
        '<link rel="stylesheet" href="/assets/tsun-home-feedback.css">\n'
        '<script defer src="/assets/feedback-history.js"></script>\n'
        '<script defer src="/assets/tsun-home-feedback.js"></script>\n</head>'
    ))
    page = replace_once(page, "</body>", dialog + "</body>")
    return page

page = build_homepage(page)
path.write_text(page, encoding="utf-8")
print(f"Storefront HTML {path.stat().st_size:,} bytes, {sum(1 for _ in media.iterdir())} external media files.")

build_product_pages(output, preview)

# Direct links for mobile review are generated only for preview deployments.
if preview:
    review_entry = """<script>
    window.addEventListener('load', () => {
      TsunI18n.setLocale('zh-Hant');
      document.getElementById('tsunEnterBtn').click();
      const name = document.getElementById('firstName');
      name.value = 'Lucky';
      name.dispatchEvent(new Event('input', {bubbles:true}));
      document.getElementById('customNextBtn').click();
    }, {once:true});
    </script>"""
    (output / "portrait-preview.html").write_text(
        page.replace("</body>", review_entry + "</body>"), encoding="utf-8"
    )
    contact_entry = review_entry.replace(
        "document.getElementById('customNextBtn').click();",
        "document.querySelector('.tab[data-tab=decor-back]').click();",
    )
    (output / "contact-preview.html").write_text(
        page.replace("</body>", contact_entry + "</body>"), encoding="utf-8"
    )
    # In-memory sample only. The preview host disables live payment sessions.
    payment_entry = """<script>
    window.addEventListener('load', async () => {
      if (!location.hostname.endsWith('.vercel.app')) return;
      TsunI18n.setLocale(tsunHomeEntry.searchParams.get('lang')==='zh-Hant'?'zh-Hant':'en');
      document.getElementById('tsunEnterBtn').click();
      currentOrder={id:'TS-PREVIEW',items:[captureTagDesign()],pricingVersion:storefrontShipping.pricingVersion,
        shippingDestination:'HK',shipName:'Demo',shipPhone:'00000000',shipAddress:'Preview, Hong Kong',shippingStreet:'Preview, Hong Kong'};
      go('checkout');
      renderPaymentOrder(currentOrder);
      await document.fonts.ready;
      requestAnimationFrame(()=>{
        const help=document.getElementById('tsunPaymentHelp').getBoundingClientRect();
        window.scrollTo({top:scrollY+help.bottom-innerHeight*0.76,behavior:'instant'});
      });
    }, {once:true});
    </script>"""
    checkout_preview = page.replace("</body>", payment_entry + "</body>")
    (output / "payment-preview.html").write_text(checkout_preview, encoding="utf-8")
    # Compare the standard same-tab iOS Universal Link on a physical phone.
    (output / "payment-universal-preview.html").write_text(
        replace_once(checkout_preview, f' data-app-link="{CHAT_APP_URL}"', ''), encoding="utf-8"
    )
    (output / "responsive-preview.html").write_text("""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow">
<title>8TSUN8 responsive preview</title>
<style>body{margin:0;padding:16px;background:#e8eef0;font:14px system-ui;text-align:center}label{display:block;margin-bottom:14px}iframe{display:block;width:390px;height:844px;max-width:100%;margin:auto;border:1px solid #afc3cc;border-radius:18px;background:white}</style>
</head><body><label>Preview width <select id="width"><option>360</option><option selected>390</option><option>430</option></select> px</label>
<iframe id="store" title="8TSUN8 mobile preview" src="/"></iframe>
<script>document.getElementById('width').addEventListener('change',event=>{document.getElementById('store').style.width=event.target.value+'px';});</script>
</body></html>""", encoding="utf-8")

if preview:
    feedback_js = output / "assets/tsun-home-feedback.js"
    if feedback_js.exists():
        code=feedback_js.read_text()
        code=code.replace("showHomeStatus('Could not refresh likes.','暫時未能更新讚好數。');","showHomeStatus('','');").replace("total===null?'…'","total===null?''")
        feedback_js.write_text(code)
    tour = r"""<style>
.lt-en,html[lang=en] .lt-zh{display:none!important}html[lang=en] .lt-en{display:inline!important}
.lt-row{display:flex;justify-content:center;gap:clamp(6px,3vw,26px);margin:13px auto 6px;pointer-events:auto}
.lt-row button,#lt-demo button{font:inherit;color:inherit;background:none;padding:0;border:0;cursor:pointer}
.lt-row button{font-size:clamp(10px,2.85vw,13px);font-weight:650;min-width:50px}
.lt-row svg,#lt-demo svg{display:block;width:24px;height:24px;margin:0 auto 5px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.lt-row svg{box-sizing:content-box;padding:7px;border-radius:14px;background:#dcf3ed;color:#176756}
.lt-row button:nth-child(2) svg{background:#ffedda;color:#9b522e}.lt-row button:nth-child(3) svg{background:#dcedff;color:#21577e}.lt-row button:last-child svg{background:#ffe2ec;color:#ad4969}
#lt-demo{padding:48px 14px 24px;color:#203f4d;text-align:center;max-width:960px;margin:auto;scroll-margin-top:70px}
#lt-demo h2{font-size:clamp(23px,4vw,36px);letter-spacing:-.035em;margin:8px auto 18px;line-height:1.24}
#lt-demo small{font-size:10px;letter-spacing:2px;font-weight:750;color:#40736e}
.lt-show{background:radial-gradient(circle at 50% 38%,#fff9dc 0 18%,transparent 18.2%),linear-gradient(145deg,#dff4f2,#ddedf9);border-radius:28px;padding:22px 6px 18px;position:relative}
.lt-phone{width:194px;height:248px;background:white;border:5px solid #234353;border-radius:27px;box-shadow:0 13px 24px #29527625;margin:auto;padding:10px;position:relative;overflow:hidden}
.lt-phone:before{content:'';display:block;width:48px;height:5px;border-radius:6px;background:#234353;margin:0 auto 8px}
#lt-demo .lt-phone svg{width:60px;height:60px;margin:6px auto}
#lt-demo .lt-chip{display:block;font-size:12px;background:#224859;color:white;padding:9px 2px;border-radius:20px;margin:6px auto;font-weight:650}
#lt-demo .lt-chip.loc{background:#d3f3e6;color:#155f52}
.lt-screen{font-size:13px;line-height:1.45}.lt-screen strong{font-size:18px;display:block}
.lt-map{height:100px;border-radius:15px;background:linear-gradient(33deg,transparent 45%,white 46% 50%,transparent 51%),linear-gradient(112deg,#c5e8d4 30%,white 31% 35%,#f5ebcf 36% 70%,#addbed 71%);padding:12px;color:#d14b54}
.lt-step{margin:19px auto 4px;font-weight:750;font-size:16px}.lt-note{font-size:13px;line-height:1.5;margin:0 auto;max-width:440px;min-height:40px}
#lt-demo .lt-pause{position:absolute;right:11px;top:13px;background:#ffffffd9;border-radius:50%;width:38px;height:38px;font-size:15px}
#lt-demo .lt-dots button{padding:10px 3px} .lt-dots button:before{content:'';display:block;border-radius:5px;background:#b0cdda;height:5px;width:25px}.lt-dots button[aria-current=true]:before{background:#24495a}
.lt-mails{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:auto}
.lt-mails article{padding:20px;text-align:left;background:#f1f7fb;border-radius:20px;font-size:14px;line-height:1.55}
.lt-mails article+article{background:#eaf7f0}.lt-mails b{display:block;margin:9px auto 4px;font-size:17px}
#lt-demo .lt-mails svg{display:inline-block;vertical-align:middle;margin:0 7px 0 0}
.lt-fine{font-size:12px;color:#536e79;line-height:1.6;max-width:590px;margin:15px auto}
@media(max-width:640px){.lt-mails{grid-template-columns:1fr}.lt-row{margin-top:9px}.lt-row svg{width:20px;height:20px;padding:6px}}
@media(max-width:700px),(pointer:coarse) and (max-height:550px){
#confirm #tagFinale{min-height:0!important;height:var(--lt-height,calc(100dvh - 152px))!important;overflow:hidden}
#confirm #tagFinale .finale-heading{top:5%}
#confirm #tagFinale .finale-bottom{bottom:3%}
#confirm #tagFinale.is-open .finale-stage{inset:0!important}
#confirm #tagFinale.is-open .finale-object{top:var(--lt-center,53%)!important;left:50%!important;width:var(--lt-size,36cqw)!important;margin-left:calc(var(--lt-size,36cqw)*-.5)!important;margin-top:calc(var(--lt-size,36cqw)*-.57)!important}
#confirm #tagFinale .finale-facts{inset:28% 12px 21%}
#confirm #tagFinale:not(.is-open) .finale-stage{inset:20% 0 14%}
#confirm #tagFinale:not(.is-open) .finale-object{top:50%}
#confirm #tagFinale .finale-face-label{text-shadow:0 1px 4px #173944;font-size:clamp(9px,2.7vw,12px)}
#confirm #tagFinale.lt-short .finale-heading>span,#confirm #tagFinale.lt-short .finale-heading p,#confirm #tagFinale.lt-short .finale-bottom p{display:none}
#confirm #tagFinale.lt-short .finale-heading h2{margin:0;font-size:24px}
#confirm #tagFinale.lt-short .finale-facts{inset:19% 6px 18%}
}
@keyframes lt-rise{from{opacity:.25;transform:translateY(9px)}}@keyframes lt-tap{from{transform:translateY(22px) rotate(-10deg)}to{transform:translateY(0)}}
@media(prefers-reduced-motion:no-preference){.lt-screen{animation:lt-rise .32s ease-out}.lt-tap{animation:lt-tap 1s ease-out}}
.lt-phone .lt-chip.loc{font-size:11px!important;line-height:1.15;padding:6px 3px!important}.lt-phone .lt-tap svg{height:48px!important}
</style>
<script>
(()=>{
const q=s=>document.querySelector(s),bi=(z,e)=>'<span class="lt-zh">'+z+'</span><span class="lt-en">'+e+'</span>';
const root=q('#tsunProfileDocument')?.shadowRoot;
function setup(){
 const banner=root?.querySelector('.lost-banner');
 if(!banner||banner.querySelector('.lt-help'))return;
 const style=document.createElement('style');
 style.textContent='.lost-banner>.lb-sub,.lost-banner>.lb-btn{display:none!important}.lt-help button{font:inherit;font-weight:700;border:0;width:100%;padding:13px 6px;line-height:1.35;border-radius:13px;color:white;background:#df5050;cursor:pointer}.lt-help button+button{margin-top:9px;background:#235567}.lt-help p{font-size:13px;line-height:1.5;margin:8px 0;color:#783f41}';
 root.append(style);
 const box=document.createElement('div');box.className='lt-help';box.translate=false;
 box.innerHTML='<p></p><button type="button"></button><button type="button"></button><p role="status"></p>';
 const [sub,phone,share,msg]=box.children;
 function render(){
 const en=document.documentElement.lang.startsWith('en');
 sub.textContent=en?'Call my owner or share your approximate location with them.':'請致電我的主人，或向主人分享你的大概位置。';
 phone.textContent=en?'Call owner':'致電主人';
 share.textContent=en?'Share my location with the owner':'分享我的位置給主人';
 msg.textContent='';
 phone.onclick=()=>msg.textContent=en?'Demo only. No call will be made.':'示範模式，不會撥出電話。';
 share.onclick=()=>msg.textContent=en?'Demo only. With your permission, the owner would receive a map link, time and estimated accuracy. No location is collected here.':'示範模式，不會取得你的位置。實際使用時，經你同意後，主人會收到地圖連結、時間及估計誤差。';
 }
 banner.append(box);render();new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
}
if(root){setup();new MutationObserver(setup).observe(root,{childList:true,subtree:true})}
const tag=q('#tagFinale'),review=q('#confirm');
function fit(){
 if(!tag?.offsetWidth)return;
 const box=tag.getBoundingClientRect(),v=window.visualViewport,bar=q('#confirm .review-next-actions'),bottom=bar&&getComputedStyle(bar).position==='fixed'?bar.getBoundingClientRect().top:innerHeight;
 const height=Math.max(325,Math.floor(Math.min(bottom,(v?.height||innerHeight)+(v?.offsetTop||0))-Math.max(0,box.top)-6));
 tag.style.setProperty('--lt-height',height+'px');tag.classList.toggle('lt-short',height<465);
 const head=tag.querySelector('.finale-heading').getBoundingClientRect().bottom-box.top+10;
 const foot=Math.min(height-78,tag.querySelector('.finale-bottom').getBoundingClientRect().top-box.top-14);
 const size=Math.max(82,Math.min(185,box.width*.37,(foot-head-29)/1.14));
 const center=Math.max(head+size*.57,Math.min(height*.52,foot-size*.57-28));
 tag.style.setProperty('--lt-size',size+'px');tag.style.setProperty('--lt-center',center+'px');
}
let raf;function schedule(){cancelAnimationFrame(raf);raf=requestAnimationFrame(fit)}
for(const el of [tag,review])if(el)new MutationObserver(schedule).observe(el,{attributes:true,attributeFilter:['class']});
window.addEventListener('resize',schedule);window.visualViewport?.addEventListener('resize',schedule);window.addEventListener('scroll',schedule,{passive:true});document.fonts.ready.then(schedule);
const paths=['M5 2h10v20H5z M9 19h2 M18 7q4 5 0 10 M21 4q6 8 0 16','M4 3h16v18H4z M9 9a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M7 18q5-8 10 0','M6 2l4 5-3 3q2 5 7 7l3-3 5 4-2 4Q5 21 2 5z','M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13 M9 9a3 3 0 1 0 6 0 3 3 0 1 0-6 0','M2 5h20v14H2z M2 5l10 8L22 5'];
const icon=i=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[i]+'"/></svg>';
const dog='<img src="data:image/webp;base64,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" alt="" style="display:block;width:78px;height:78px;object-fit:contain;margin:1px auto">';
const labels=[bi('NFC 輕碰','NFC tap'),bi('寵物檔案','Pet profile'),bi('一鍵致電','Call owner'),bi('分享位置','Share location')];
const row=document.createElement('div');row.className='lt-row';row.translate=false;row.innerHTML=labels.map((l,i)=>'<button type="button">'+icon(i)+l+'</button>').join('');
const desc=q('.ts-journey-description');if(desc){desc.translate=false;desc.innerHTML=bi('手機輕碰狗牌，給牠多一個回家的辦法。','One tap. One more way home.');desc.after(row)}else q('#tsunEnterBtn')?.before(row);
const demo=document.createElement('section');demo.id='lt-demo';demo.translate=false;
const call='<span class="lt-chip">'+bi('致電主人','Call owner')+'</span>',loc='<span class="lt-chip loc">'+bi('分享我的位置給主人','Share my location with the owner')+'</span>';
const map='<div class="lt-map">'+icon(3)+'</div>';
const steps=[
['<div class="lt-tap">'+dog+'<strong>'+bi('你的寵物','Your Pet')+'</strong>'+icon(0)+'</div>8TSUN8 · NFC',bi('用手機輕碰狗牌','Tap the tag'),bi('將支援 NFC 的手機靠近狗牌背面。','Hold an NFC-enabled phone near the back of the tag.')],
[icon(0)+'<strong>8TSUN8</strong><br>www.8tsun8.com<span class="lt-chip">'+bi('開啟連結','Open link')+'</span>',bi('點一下手機通知','Open the notification'),bi('點開連結，即可查看 你家寵物的檔案。','Follow the link to see your pet’s profile.')],
[dog+'<strong>'+bi('你的寵物','Your Pet')+'</strong>'+bi('中華田園犬','Chinese Village Dog')+'<br><br>'+icon(4),bi('查看寵物檔案','Meet Your Pet'),bi('檔案開啟後，主人會收到第一封電郵。','Opening the profile sends the owner an email.')],
[dog+'<strong>'+bi('你的寵物','Your Pet')+'</strong>'+call+loc,bi('一鍵致電主人','Call the owner'),bi('直接打電話，或選擇分享所在位置。','Call directly or choose to share your location.')],
[map+loc+bi('允許分享手機位置','Allow location access'),bi('自願分享大概位置','Choose to share a location'),bi('拾獲者同意後，才會分享手機的大概位置。','The finder’s approximate phone location is shared only with permission.')],
['<strong>8TSUN8</strong>'+bi('收到位置通知','Location received')+map+'14:32 · ± 35 m',bi('主人收到地圖連結','The owner gets a map link'),bi('第二封電郵附有時間及估計誤差。','The second email includes the time and estimated accuracy.')]];
demo.innerHTML='<small>8TSUN8 &nbsp; / &nbsp; NFC</small><h2>'+bi('如果有人遇見了你的寵物…','If someone finds Your Pet…')+'</h2><div class="lt-show"><button type="button" class="lt-pause"></button><div class="lt-phone"></div><div class="lt-step"></div><div class="lt-note"></div><div class="lt-dots">'+steps.map((s,i)=>'<button type="button" aria-label="Step '+(i+1)+'"></button>').join('')+'</div><small>'+bi('功能示範 · 模擬資料','DEMO · SAMPLE DATA')+'</small></div><br><h2>'+bi('主人會收到甚麼？','What reaches you?')+'</h2><div class="lt-mails"><article>'+icon(4)+'<small>01 · 8TSUN8 PET TAG</small><b>'+bi('有人查看了 你家寵物的檔案','Someone viewed your pet’s profile')+'</b>'+bi('有人透過狗牌開啟檔案時，你就會收到電郵，即使對方沒有分享位置。','You get an email when the profile opens, even if the finder chooses not to share a location.')+'</article><article>'+icon(3)+'<small>02 · 8TSUN8 PET TAG</small><b>'+bi('有人分享了大概位置','A finder shared a location')+'</b>'+bi('對方同意分享後，你會再收到一封電郵，內附地圖連結、時間及估計誤差。','With the finder’s permission, a second email includes a map link, time and estimated accuracy.')+'</article></div><p class="lt-fine">'+bi('位置來自拾獲者的手機，準確度視乎裝置及周圍環境而定。狗牌不提供即時 GPS 追蹤。','Accuracy depends on the finder’s phone and surroundings. The tag does not provide live GPS tracking.')+'</p>';
q('.ts-journey-opening').after(demo);
let i=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches,visible=false,timer;
const dots=[...demo.querySelectorAll('.lt-dots button')],pause=q('.lt-pause');
function draw(n){i=n;clearTimeout(timer);q('.lt-phone').innerHTML='<div class="lt-screen">'+steps[i][0]+'</div>';q('.lt-step').innerHTML=steps[i][1];q('.lt-note').innerHTML=steps[i][2];dots.forEach((b,j)=>b.setAttribute('aria-current',j===i));pause.textContent=paused?'▶':'Ⅱ';pause.setAttribute('aria-label',paused?'播放 Play':'暫停 Pause');if(visible&&!paused&&!document.hidden)timer=setTimeout(()=>draw((i+1)%6),2000)}
pause.onclick=()=>{paused=!paused;draw(i)};dots.forEach((b,j)=>b.onclick=()=>{paused=true;draw(j)});
[...row.children].forEach((b,j)=>b.onclick=()=>{demo.scrollIntoView({block:'start'});draw([0,2,3,4][j])});
new IntersectionObserver(([e])=>{visible=e.isIntersecting;draw(i)},{threshold:.25}).observe(q('.lt-show'));document.addEventListener('visibilitychange',()=>draw(i));draw(0);
})();
</script>"""
    trial = page.replace("tsun-home-feedback.js\"","tsun-home-feedback.js?v=1215b\"").replace("</body>",tour+"</body>")
    (output / "index.html").write_text(trial, encoding="utf-8")
    sample = """<script>
window.addEventListener('load',()=>{
 TsunI18n.setLocale('zh-Hant');
 document.getElementById('tsunEnterBtn').click();
 Object.assign(state,{petName:'Lucky',ownerName:'Simon',ownerPhone:'12345678'});
 go('confirm');
 function expand(){
 const card=document.getElementById('tagFinale');
 if(!card.classList.contains('is-open'))document.getElementById('finaleStage').click();
 }
 setTimeout(expand,450);
 setTimeout(expand,4900);
},{once:true});
</script>"""
    (output / "tag-preview.html").write_text(trial.replace("</body>",sample+"</body>"),encoding="utf-8")
