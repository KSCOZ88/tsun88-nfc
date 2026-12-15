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
