#!/usr/bin/env python3
"""Publish the assembled site with cacheable media separate from the HTML."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import shutil

from paid_storefront import install_paid_order, paid_preview
from mobile_preferences import install_preferences
from home_loading import defer_offscreen_media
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
    # Only family-level recordings have a visible subtype note.
    family_keys = [key for key, v in voices.items() if v["kind"] == "family-recording"]
    html = replace_once(html, 'function renderVisibleBoard(el,side){', """
const familyRecordingKeys = """ + json.dumps(family_keys) + """;
function renderVisibleBoard(el,side){
  if(el?.id==='builderPreview'){
    const note=document.getElementById('barkNotice');
    const key=state.selectedBreedKey;
    if(note){
      note.hidden=!(side==='front' && portraitChosen && familyRecordingKeys.includes(key));
      if(!note.hidden){
        const collie=key==='rough-collie';
        note.firstElementChild.textContent=collie?'Collie recording':'Schnauzer recording';
        note.lastElementChild.textContent=collie?'柯利犬錄音':'雪納瑞錄音';
      }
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
    # Gaze rendering is optional. Detaching its canvas (e.g. Reduce Motion or
    # scrolling) must not silence a selected voice. Sound already stops on
    # selection changes, page changes, visibilitychange and pagehide.
    html = replace_once(html,
        "if(reaction||pendingReaction||barkingUntil>performance.now())window.tsunPreviewBark?.stop();barkingUntil=0;",
        "barkingUntil=0;")
    html = replace_once(html, "if(reaction||pendingReaction)window.tsunPreviewBark?.stop();stop();if(!current)return;",
                        "stop();if(!current)return;")
    html = replace_once(html, "function deactivate(){pointer=null;if(reaction||pendingReaction)window.tsunPreviewBark?.stop();stop();}",
                        "function deactivate(){pointer=null;stop();}")
    html = replace_once(html, "window.tsunPreviewReaction=()=>react({type:'selection',target:board});",
                        """window.tsunPreviewReaction=()=>{
    if(!enabled())window.tsunPreviewBark?.play(state.selectedBreedKey);
    else react({type:'selection',target:board});
  };""")
    return replace_once(html,
        "const key=breed==='__reveal'?'__reveal':Object.hasOwn(voices,breed)?breed:'native-medium';",
        "const key=breed; if(key!=='__reveal'&&!Object.hasOwn(voices,key)){failed();return;}")


page = install_breed_voices(page)
credits_path = output / "audio-credits.html"
credits = credits_path.read_text(encoding="utf-8")
for before, after in [
    ("The remaining 11 options use individual simulated effects, not recordings of those breeds.",
     "The other 12 options use individual sound effects created for these previews."),
    ("Simulated effects: ", "Sound effects for "),
    ("Simulated effects made with", "Sound effects made with"),
    ("Old English Sheepdog and Bernese Mountain Dog.", "Old English Sheepdog, Bernese Mountain Dog and Shetland Sheepdog."),
    ("其餘 11 個選項暫用獨立模擬音效，不代表該品種的實錄。", "其餘 12 個選項使用為試聽而製作的獨立音效。"),
    ("暫用模擬音效：", "使用音效的犬種包括"),
    ("模擬音效使用", "音效使用"),
    ("薩摩耶、日系秋田、古牧、伯恩山。", "薩摩耶、日系秋田、古牧、伯恩山、喜樂蒂牧羊犬。"),
]:
    credits = replace_once(credits, before, after)
    # The storefront also embeds these translations for its policy viewer.
    page = replace_once(page, before, after)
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
            tile["opening"] = media_url(opening_art[key], 'webp')
    # Resolve the mobile viewport before the preload scanner evaluates media
    # queries. The two belts run in opposite directions, with different offsets.
    viewport = '<meta name="viewport" content="width=device-width,initial-scale=1">'
    preload = []
    for query, field, count in [('max-width:760px', 'opening', 5), ('min-width:761px', 'src', 6)]:
        for key in rows[0][2:2+count] + rows[1][1:1+count]:
            url = catalogue["tiles"][key][field]
            preload.append(f'<link rel="preload" as="image" href="{url}" media="({query})">')
    page = replace_once(page, viewport, viewport + "\n" + "\n".join(preload))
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
                        "const item=waveDesigns[design];slot.img.fetchPriority=inView?'auto':'low';paintWaveArtwork(slot,item,metrics.compact);slot.compact=metrics.compact;")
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
        const help=document.getElementById('tsunSpecificPaymentMethods').getBoundingClientRect();
        window.scrollTo({top:scrollY+help.top-78,behavior:'instant'});
      });
    }, {once:true});
    </script>"""
    (output / "responsive-preview.html").write_text("""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow">
<title>8TSUN8 responsive preview</title>
<style>body{margin:0;padding:16px;background:#e8eef0;font:14px system-ui;text-align:center}label{display:block;margin-bottom:14px}iframe{display:block;width:390px;height:844px;max-width:100%;margin:auto;border:1px solid #afc3cc;border-radius:18px;background:white}</style>
</head><body><label>Preview width <select id="width"><option>360</option><option selected>390</option><option>430</option></select> px</label>
<iframe id="store" title="8TSUN8 mobile preview" src="/"></iframe>
<script>document.getElementById('width').addEventListener('change',event=>{document.getElementById('store').style.width=event.target.value+'px';});</script>
</body></html>""", encoding="utf-8")

# Render the approved NFC tour on the storefront. Keep test entry points preview-only.
def compact_profile(page):
    page = replace_once(page, '<p>看好正反面后，下一步填写宠物资料和上传照片。</p>',
        '<p translate="no"><span class="lt-zh">下一步可直接預覽 NFC 檔案。照片及補充資料均為選填。</span><span class="lt-en">Preview your NFC profile next. Photos and extra details are optional.</span></p>')
    # Reuse the store's actual inputs and bindings in both order modes.
    start = page.index('<div class="section-title">', page.index('<section id="petProfile"'))
    end = page.index('<div class="field" id="nfcTagSelectField"',start)
    form = page.index('<div class="nfc-profile-box" id="postPaymentNfcForm">')
    grid = page.index('<div class="nfc-fields">',form)
    privacy = page.index('<div class="nfc-privacy">',grid)
    fields = {}
    for row in page[grid:privacy].splitlines():
        if '<div class="field' in row:
            key = re.search('for="nfc(.*?)"',row)[1].removesuffix('Button')
            fields[key] = row.strip()
    def take(*names):
        return '\n'.join(fields.pop(name) for name in names)
    main = take('Gender','OwnerMessage','BackupPhone')
    extra = take('BirthDate','Neutered','CoatMarks','Diet','Personality')
    paid = take('BackupOwnerName','Location','Clinic','ClinicPhone')
    auto = take('OwnerName','OwnerPhone')
    breed = take('Breed')
    if fields:
        raise ValueError(list(fields))
    page = page[:form]+f'''<div class="nfc-profile-box" id="postPaymentNfcForm">
    <div class="nfc-fields quick-main">
    <div hidden>{auto}</div>
    <div class="wide" id="quickBreed">{breed}</div>
    {main}
    <details class="wide quick-more">
      <summary translate="no"><span class="lt-zh">更多寵物資料（選填）</span><span class="lt-en">More pet details (optional)</span></summary>
      <div class="nfc-fields">{extra}</div>
    </details>
    <div class="wide nfc-fields quick-paid">{paid}</div>
    </div>
    <div class="quick-notice" translate="no"><span class="lt-zh">掃描狗牌的人可查看這些資料。請勿填寫詳細住址或證件號碼。</span><span class="lt-en">Anyone who scans the tag can see these details. Leave out your full address and ID numbers.</span></div>
    '''+page[page.index('</div>',privacy)+6:]
    page = page[:start]+'''<div class="section-title" translate="no">
      <h2><span class="lt-zh">建立牠的 NFC 檔案</span><span class="lt-en">Create your pet’s NFC profile</span></h2>
      <p class="quick-new"><span class="lt-zh">基本資料已自動填妥，可直接預覽，付款後也能補充。</span><span class="lt-en">The basics are filled in. Preview now or add more after payment.</span></p>
    </div>
    '''+page[end:]
    page = replace_once(page,'<p id="nfcDraftPhone"', '<p id="quickOwner" translate="no"></p><p id="nfcDraftPhone"')
    page = replace_once(page, "document.getElementById('nfcDraftPhone').textContent=", """document.getElementById('quickOwner').textContent=state.ownerName||'';
  document.getElementById('nfcDraftPhone').textContent=""")
    page = replace_once(page, "document.getElementById('nfcContinueBtn').textContent=en?'Next':'下一步';", """document.getElementById('nfcContinueBtn').textContent=en?'Preview NFC profile':'預覽 NFC 檔案';
  document.getElementById('nfcOwnerMessage').placeholder=en?'I’m shy. Please approach slowly and call my owner.':'牠比較膽小，請慢慢靠近，然後致電給我。';""")
    page = replace_once(page, "function hydrateNfcInputs(){", """function hydrateNfcInputs(){
  const panel=document.getElementById('petProfile');
  panel.classList.toggle('paid-profile',nfcEditingPaidOrder);
  panel.querySelector('.quick-more').open=nfcEditingPaidOrder;""")
    page = replace_once(page, "  for(const [id,key]of Object.entries(NFC_FIELD_KEYS)){const el=document.getElementById(id);if(el)el.value=", """  document.getElementById('quickBreed').hidden=!nfcEditingPaidOrder&&!!state.nfcProfile.breed?.trim();
  for(const [id,key]of Object.entries(NFC_FIELD_KEYS)){const el=document.getElementById(id);if(el)el.value=""")
    page = replace_once(page, "const field=document.getElementById(missing[0][0]);field.scrollIntoView", """document.getElementById('quickBreed').hidden=false;
  const field=document.getElementById(missing[0][0]);field.scrollIntoView""")
    page = replace_once(page,"'返回配送资料':'返回正反面预览'", "'返回配送资料':'返回'")
    page = replace_once(page, 'for="nfcOwnerMessage">主人留言', 'for="nfcOwnerMessage" translate="no"><span class="lt-zh">主人留言（選填）</span><span class="lt-en">Note for the finder (optional)</span>')
    page = replace_once(page, 'for="nfcGender">性别','for="nfcGender" translate="no"><span class="lt-zh">性別（選填）</span><span class="lt-en">Sex (optional)</span>')
    page = page.replace('>Choose from photos</span><span class="nfc-pick-zh">從相簿選擇</span>', '>Change photo (optional)</span><span class="nfc-pick-zh">更換照片（選填）</span>')
    page = replace_once(page, "ownerMessage:'If you find my dog，Please contact me！'", "ownerMessage:''")
    page = replace_once(page, "  TsunProfileTheme.apply(content,TsunProfileTheme.forOrder(profileOrder));", """  if(previewOrder){
    const tags=content.querySelector('.profile-tags');
    if(!p.gender)tags.firstElementChild.remove();
    if(!p.neutered)tags.lastElementChild.remove();
    if(!tags.childElementCount)tags.remove();
    for(const row of content.querySelectorAll('.profile-row')){
      const cell=row.querySelector('strong');
      if(!cell.hasAttribute('translate')&&cell.textContent==='未填写')row.remove();
    }
    if(!p.owner_message?.trim()){
      const label=content.querySelector('.profile-card h4');
      label.nextElementSibling.remove();label.remove();
    }
    for(const card of content.querySelectorAll('.profile-card:not(.profile-help)')){
      if(!card.querySelector('.profile-row'))card.remove();
    }
  }
  TsunProfileTheme.apply(content,TsunProfileTheme.forOrder(profileOrder));""")
    return replace_once(page, '</head>', """<style>
#petProfile:not(.paid-profile) .quick-paid,#petProfile.paid-profile .quick-new,#quickBreed[hidden],#petProfile #nfcDraftMessage{display:none!important}
#petProfile .quick-main{grid-template-columns:minmax(0,1fr);gap:16px}
#petProfile .quick-main .field{margin:0;min-width:0}
#petProfile .quick-main input:not([type=radio]),#petProfile textarea{font-size:16px}
#petProfile .quick-more{border-top:1px solid #dce9ee}
#petProfile .quick-more summary{list-style:none;cursor:pointer;color:#245469;padding:16px 0;display:flex;align-items:center;justify-content:space-between;font-weight:650;font-size:15px}
.quick-more summary::-webkit-details-marker{display:none}
.quick-more summary:after{content:'+';font-size:21px;line-height:1}
.quick-more[open] summary:after{content:'−'}
.quick-notice{font-size:13px;line-height:1.5;color:#506975}
.quick-more[open],.paid-profile .quick-paid{margin-bottom:10px}
#petProfile .nfc-draft-preview{padding:0;border:0}
#petProfile #nfcDraftCard{min-height:0;padding-bottom:14px}
#nfcDraftCard #quickOwner,#nfcDraftCard #nfcDraftPhone{display:inline-block;margin:4px 5px;font-weight:600}
#nfcDraftCard #quickOwner:empty{display:none}
#petProfile #nfcDraftCard h3{margin:10px 0 3px;overflow-wrap:anywhere}
#petProfile #nfcDraftCard #nfcDraftBreed{margin:3px 8px}
@media(max-width:760px){
 #petProfile .section-title{margin:4px auto 14px}
 #petProfile .section-title h2{font-size:23px;line-height:1.25}
 #petProfile .section-title p{font-size:14px;line-height:1.5;margin:6px auto}
 #petProfile #nfcDraftCard .nfc-draft-portrait-area{display:flex;align-items:center;justify-content:center;gap:12px;padding:13px 8px}
 #petProfile #nfcDraftCard .nfc-draft-photo{margin:0;width:82px;height:82px;flex:none;border-width:0}
 #petProfile #nfcDraftCard .nfc-portrait-upload{margin:0;max-width:60%}
 #petProfile .nfc-portrait-choose{padding:7px 12px}
 #nfcPhotoStatus:empty{display:none!important}
 #petProfile.active .nfc-draft-actions{padding-left:62px;gap:8px}
 body.tsun-nfc-draft-open #tsunMusicBtn{bottom:calc(12px + env(safe-area-inset-bottom))!important;left:10px!important}
 #petProfile .nfc-draft-actions button{padding-inline:10px}
 #petProfile .nfc-choice{padding:6px 14px;margin:0;min-height:44px}
 #petProfile .nfc-choice input{width:16px;height:16px;min-height:0;padding:0}
 #petProfile .quick-main{gap:13px}
 #petProfile #nfcOwnerMessage{min-height:74px;height:76px;padding:12px;line-height:1.5}
 #petProfile .nfc-profile-box{padding:15px}
 #petProfile .nfc-draft-layout{gap:12px}
 #petProfile #nfcContinueBtn{font-size:15px}
 #petProfile{padding-bottom:calc(105px + env(safe-area-inset-bottom))}
}
</style></head>""")

def install_nfc_tour(page):
    page = compact_profile(page)
    page = install_paid_order(page, replace_once)
    page = install_preferences(page, replace_once)
    page = defer_offscreen_media(page, replace_once)
    # Keep the NFC tour, reader and product guide in one visual sequence.
    page = replace_once(page, 'Tap a book to preview the profile.</span>', 'Swipe to explore. Tap to open.</span>')
    page = replace_once(page, '輕觸書本，預覽檔案。</span>', '左右滑動選書，輕按封面打開檔案。</span>')
    page = replace_once(page, '>Explore custom pet tags</a>', '>Explore our custom pet tags</a>')
    page = replace_once(page, '<p class="ts-profile-demo-label">', '''<p class="ts-story-bridge" translate="no"><span class="ts-start-en" lang="en">Every 8TSUN8 tag opens a little world of its own.</span><span class="ts-start-zh" lang="zh-Hant">每一枚 8TSUN8 名牌，都藏着一個屬於牠的小世界。</span></p><p class="ts-profile-demo-label">''')
    paw = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><ellipse cx="4" cy="10" rx="2.4" ry="3.4"/><ellipse cx="9" cy="5" rx="2.5" ry="3.5"/><ellipse cx="15" cy="5" rx="2.5" ry="3.5"/><ellipse cx="20" cy="10" rx="2.4" ry="3.4"/><path d="M5 18Q12 4 19 18Q21 24 14 21Q12 20 10 21Q3 24 5 18"/></svg>'
    trail = '<div class="ts-paw-path" aria-hidden="true">' + paw * 3 + '</div>'
    for marker in ('<header class="ts-profile-heading">','<div class="ts-tag-feature">'):
        page = replace_once(page, marker, trail + marker)
    page = replace_once(page, '</head>', """<style>
#tsunEnterGate #lt-demo{padding-bottom:0}
#tsunEnterGate #lt-demo .lt-fine{margin-bottom:0}
#tsunEnterGate #tsunProfileStory{padding-top:0;background:linear-gradient(#fbfcfd 0%,#f5fbfd 60%,#edf8fd 100%);margin:0;scroll-margin-top:74px}
#tsunEnterGate #tsunProfileStory .ts-profile-heading{padding:0 14px 6px!important}
#tsunProfileStory .ts-story-bridge{font:400 clamp(16px,2vw,18px)/1.6 system-ui,sans-serif;color:#426371;max-width:29em;margin:8px auto;text-align:center;text-wrap:balance}
#tsunProfileStory .ts-profile-demo-label{margin:8px auto;color:#5e7580;font-size:13px;line-height:1.5}
/* The cover already carries the keyboard focus ring in its own 3D plane. */
#tsunBookRail .ts-profile-book:focus{outline:none!important}
#tsunEnterGate #tsunReadBook{display:none!important}
#tsunEnterGate #tsunProfileLibrary{margin-bottom:0;padding-bottom:1px}
#tsunEnterGate #tsunProfileLibrary .ts-book-hint{margin:10px 0 0;color:#476775;font-size:14px}
#tsunEnterGate #tsunCustomPetTagInfo{background:linear-gradient(#edf8fd,#def2fc 70%,#eaf7fc);padding-top:0}
#tsunCustomPetTagInfo .ts-tag-feature{background:none;border-radius:0;padding-top:0}
#tsunEnterGate #lt-demo h2,#tsunEnterGate #tsunProfileStory #tsunProfileHeading,#tsunEnterGate #tsunCustomPetTagHeading{font:750 clamp(23px,6vw,36px)/1.3 system-ui,sans-serif!important;letter-spacing:-.025em!important;color:#193e4b!important;text-wrap:balance}
#tsunCustomPetTagInfo .ts-tag-description a{background:transparent;color:#174c64;font-size:15px;font-weight:650;text-decoration:underline;text-underline-offset:5px;text-decoration-thickness:1px;min-height:44px;max-width:100%;padding:6px 0;gap:7px;border-radius:0}
#tsunCustomPetTagInfo .ts-tag-description a:hover{color:#06705a}
#tsunCustomPetTagInfo .ts-tag-description a::after{background:none;content:'→';line-height:1}
#tsunCustomPetTagInfo .ts-tag-description p{margin-bottom:8px}
.ts-paw-path{height:86px;display:flex;align-items:center;justify-content:center;gap:7px;color:#599cae;pointer-events:none}
.ts-paw-path svg:nth-child(1){transform:translateY(-20px) rotate(134deg);opacity:.28}
.ts-paw-path svg:nth-child(2){transform:translateY(4px) rotate(165deg);opacity:.43}
.ts-paw-path svg:nth-child(3){transform:translateY(21px) rotate(138deg);opacity:.58}
#tsunCustomPetTagInfo .ts-paw-path{transform:scaleX(-1)}
</style></head>""")
    # Keep the original profile renderer and all 49 entries within a native modal.
    reader_begin = page.index('    function openSelectedProfile(index=selected){')
    reader_end = page.index('    // Covers, the space beneath', reader_begin)
    page = page[:reader_begin] + r"""    const bookDialog=document.createElement('dialog');
    bookDialog.id='tsunStoryDialog';
    bookDialog.setAttribute('aria-labelledby','storyPetTitle');
    bookDialog.setAttribute("translate","no");
    bookDialog.innerHTML='<div class="readerBar"><button type="button" data-prev></button><strong id="storyPetTitle"></strong><button type="button" data-next></button><button type="button" data-x autofocus>×</button></div><div class="readerScroll"><p class="readerNotice"></p><button type="button" class="readerCustom"></button></div>';
    const findReader=s=>bookDialog.querySelector(s),viewportReader=findReader('.readerScroll'),readerCTA=findReader('.readerCustom');
    story.append(bookDialog);
    readerCTA.before(profile.closest('article'));
    const sheet=profile.closest('article');
    sheet.translate=true;
    const heading=document.getElementById('tsunProfileHeading');
    heading.translate=false;
    function readerLanguage(){
      const zh=TsunI18n.locale==='zh-Hant';
      heading.textContent=zh?'每隻狗狗，都有自己的故事':'Every pet has a story';
      findReader('[data-prev]').textContent=zh?'上一隻':'Prev';
      findReader('[data-next]').textContent=zh?'下一隻':'Next';
      findReader('[data-x]').setAttribute('aria-label',zh?'關閉':'Close');
      findReader('.readerNotice').textContent=zh?'檔案示例 · 左右滑動切換毛孩':'Sample profile · Swipe to meet another pet';
      readerCTA.textContent=zh?'為我的毛孩建立專屬檔案':'Create my pet’s profile';
      rail.setAttribute('aria-label',zh?'左右滑動選書，輕按開啟檔案':'Swipe to browse, tap to open a profile');
    }
    readerLanguage();window.addEventListener('tsun-language-change',readerLanguage);
    let savedTop=0,firstIndex=0,readerTouch=null;
    function refreshReader(){
      findReader('strong').textContent=entries[selected].dog.name+' · '+(selected+1)+'/'+entries.length;
      const moreDetails=root.getElementById('tsunHomeProfileMore');
      if(moreDetails&&!moreDetails.hidden)moreDetails.open=true;
      viewportReader.scrollTop=0;
    }
    function turnReader(step){
      if(!bookDialog.open)return;
      select(selected+step,false,false);refreshReader();
      if(!motion?.matches)sheet.animate([{opacity:.5,transform:'translateX('+step*22+'px)'},{opacity:1,transform:'none'}],{duration:200});
      dogVoice.play(entries[selected].dog);
    }
    findReader('[data-prev]').onclick=()=>turnReader(-1);
    findReader('[data-next]').onclick=()=>turnReader(1);
    findReader('[data-x]').onclick=()=>bookDialog.close();
    bookDialog.addEventListener('keydown',e=>{
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();turnReader(e.key==='ArrowLeft'?-1:1);}
      e.stopPropagation();
    });
    viewportReader.addEventListener('touchstart',e=>{readerTouch=e.touches.length===1?e.touches[0]:null},{passive:true});
    viewportReader.addEventListener('touchcancel',()=>readerTouch=null);
    viewportReader.addEventListener('touchend',e=>{
      const a=readerTouch,b=e.changedTouches[0];readerTouch=null;
      if(!a||!b||a.identifier!==b.identifier)return;
      const dx=b.clientX-a.clientX,dy=b.clientY-a.clientY;
      if(Math.abs(dx)>Math.max(42,Math.abs(dy)*1.6)){if(e.cancelable)e.preventDefault();turnReader(dx<0?1:-1);}
    },{passive:false});
    bookDialog.addEventListener('close',()=>{
      gate.removeAttribute('data-book-modal');
      openingReader=false;
      if(!gate.hidden){
        gate.scrollTop=savedTop;
        if(firstIndex!==selected&&cycle)centreBook(selected);
        startFlow();
      }
    });
    readerCTA.onclick=()=>{bookDialog.close();document.getElementById('tsunEnterBtn').click()};
    function openSelectedProfile(index=selected){
      if(openingReader||bookDialog.open)return;
      savedTop=gate.scrollTop;openingReader=true;seek=null;
      endHover(false);select(index,true,false);stopFlow();firstIndex=selected;
      dogVoice.play(entries[selected].dog);
      gate.setAttribute('data-book-modal','');
      const faces=allButtons.filter(b=>Number(b.dataset.bookIndex)===selected).map(b=>b.querySelector('.ts-book-cover')).filter(Boolean);
      const duration=motion?.matches?0:380;
      if(duration)faces.forEach(face=>face.animate([{transform:'perspective(700px) rotateY(0deg)',transformOrigin:'left center'},{transform:'perspective(700px) rotateY(-125deg)',transformOrigin:'left center'}],{duration,easing:'ease-in-out'}));
      setTimeout(()=>{
        if(gate.hidden){openingReader=false;gate.removeAttribute('data-book-modal');return;}
        refreshReader();bookDialog.showModal();viewportReader.scrollTop=0;
      },duration);
    }
    function releaseReaderNavigation(){if(bookDialog.open)bookDialog.close()}
""" + page[reader_end:]
    # Moving tags, shelf covers and the reader button all open the same profile.
    # Play once in that shared gesture, before the opening animation.
    page = replace_once(page, "      dogVoice.play(entries[index].dog);\n", "")
    page = replace_once(page, "()=>{dogVoice.play(entries[selected].dog);openSelectedProfile();}",
                        "()=>openSelectedProfile()")
    page = replace_once(page, '</head>', """<style>#tsunEnterGate[data-book-modal]{overflow:hidden!important}
#tsunProfileStory>.ts-profile-sheet,#tsunProfileStory .ts-book-reader-label,#tsunProfileReading,#tsunProfileStory .ts-profile-description{display:none!important}
#tsunProfileStory .ts-profile-heading{min-height:0!important;height:auto!important;padding:32px 14px 12px!important;margin:0 auto!important}
#tsunProfileStory #tsunProfileHeading{font:750 clamp(23px,6vw,40px)/1.3 system-ui,sans-serif!important;letter-spacing:0!important;margin:0 auto 10px!important;color:#193e4b!important;text-transform:none!important}
#tsunStoryDialog:not([open]){display:none!important}
#tsunStoryDialog[open]{display:flex;flex-direction:column;position:fixed;inset:0;margin:auto;padding:0;border:none;border-radius:24px;width:min(94vw,540px);height:86vh;height:86dvh;max-height:92dvh;max-width:96vw;background:#f7fbfc;color:#183e4b;overflow:hidden;box-shadow:0 20px 65px #1234}
#tsunStoryDialog::backdrop{background:#102e407d;backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px)}
#tsunStoryDialog .readerBar{display:flex;gap:4px;align-items:center;padding:9px 8px;background:white}
#tsunStoryDialog .readerBar strong{flex:1;min-width:0;text-align:center;font:700 14px system-ui}
#tsunStoryDialog button{border:none;cursor:pointer;font:650 14px system-ui;color:#164653;background:#e4f3f6;border-radius:25px;padding:0 10px;min-height:42px}
#tsunStoryDialog button[data-x]{font-size:24px;width:42px}
#tsunStoryDialog .readerScroll{overflow:auto;overscroll-behavior:contain;touch-action:pan-y pinch-zoom;min-height:0;text-align:center;scroll-behavior:auto}
#tsunStoryDialog .readerNotice{font:14px/1.5 system-ui;margin:10px 0}
#tsunStoryDialog .ts-profile-sheet{display:block!important;margin:auto!important;padding:0!important;position:static!important;width:100%!important;max-width:100%!important;box-sizing:border-box;overflow:hidden}
#tsunStoryDialog .readerCustom{background:#194955;color:white;padding:13px 20px;margin:20px auto 32px;font-size:16px}
@media(prefers-reduced-motion:no-preference){#tsunStoryDialog[open]{animation:tsBookIn .23s ease-out}@keyframes tsBookIn{from{opacity:0;transform:translateY(20px) scale(.96)}}}</style></head>""")
    page = page.replace('function scrollToReader(){ensureProfileLibrary();gate.scrollTo({top:metrics.readStart,behavior:motion?.matches?\'auto\':\'smooth\'});}',"function scrollToReader(){ensureProfileLibrary();document.getElementById('tsunReadBook').click();}")
    (output / 'assets/tour-lucky-base.webp').write_bytes(base64.b64decode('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'))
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
.lt-show{padding:15px 6px;background:linear-gradient(145deg,#e3f6ef,#dcebf8)}
#lt-demo .lt-phone{width:min(286px,100%);height:408px;padding:8px 0 0;border-radius:32px;box-sizing:border-box}
#lt-demo .tour-shot{width:min(100%,388px);border:none;padding:0;border-radius:22px;background:#e4efee}
.tour-shot:before{display:none}.tour-photo{width:100%;height:100%;object-fit:cover}
#lt-demo .lt-pause{z-index:5;right:8px;top:8px;box-shadow:0 1px 7px #2343}
.lt-screen{height:calc(100% - 15px);overflow:auto;scrollbar-width:none}.tour-shot .lt-screen{height:100%}
#lt-demo .tour-toast{position:absolute;left:5%;top:12%;width:90%;padding:13px 15px;background:#fffffff2;box-shadow:0 6px 26px #14263938;border-radius:18px;display:block;text-align:left;line-height:1.4;font-size:13px;color:#173546}
#lt-demo .nfc-alert{display:flex;align-items:center;gap:10px;box-sizing:border-box;padding:10px 12px;color:#101014;background:rgba(250,250,252,.82);-webkit-backdrop-filter:blur(22px);backdrop-filter:blur(22px);font:14px/1.28 -apple-system,BlinkMacSystemFont,Arial,"Noto Sans CJK TC",sans-serif;letter-spacing:normal}
#lt-demo .nfc-alert b{margin:0;font-weight:600}
#lt-demo .nfc-alert svg{flex:none;width:35px;height:35px;margin:0;background:black;border-radius:9px;stroke:none}
.nfc-time{margin-left:auto;align-self:flex-start;font-size:12px;color:#525257;text-align:right}
@media(max-width:360px){#lt-demo .nfc-alert{gap:6px;padding:9px;font-size:12px}}
.tour-toast b{display:block;margin-bottom:3px}.tour-mail{text-align:left;padding:4px 15px;font:13px/1.35 Arial;color:#172c38}
.tour-head{display:flex;justify-content:space-between;color:#2160a6;margin:0 0 10px}.tour-head span{float:right;color:#637788}.tour-from{padding:9px 0;margin:7px 0 10px;border-block:1px solid #d7e0e4;font-size:11px;color:#536777}
#lt-demo .tour-mail h2{font:700 16px/1.2 Arial;letter-spacing:0;margin:6px 0}.tour-mail p{font:13px/1.4 Arial;margin:8px 0}.tour-mail a{color:#1566bb;text-decoration:underline}
.tour-shade{position:absolute;inset:0;background:#0c26374a;display:grid;place-items:center}.tour-shade>div{width:85%;border-radius:17px;background:#fffffff7;padding:16px 10px 5px}
#lt-demo .tour-shade button{display:block;border-top:1px solid #c2ced6;padding:11px;width:100%;color:#1266c9}
@keyframes tour-in{from{transform:translateY(-110%);opacity:0}to{transform:none;opacity:1}}
@keyframes tour-hide{to{opacity:0;visibility:hidden}}
.tour-toast{animation:tour-in .32s ease-out}.tour-arrive{pointer-events:none;animation:tour-in .32s ease-out,tour-hide .3s 1.3s forwards}
@media(prefers-reduced-motion:reduce){.tour-toast{animation:none}.tour-arrive{display:none}}
.lucky-frame{position:absolute;inset:0;margin:auto;width:100%;aspect-ratio:1;height:auto}.lucky-frame .tour-photo{position:absolute;inset:0;display:block}#lt-demo .tour-shot{aspect-ratio:1;height:auto}#lt-demo .tour-shot .lt-screen{position:absolute;inset:0;overflow:hidden}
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
if(!q('.ts-journey-opening'))return;
const demo=document.createElement('section');demo.id='lt-demo';demo.translate=false;
const mails=__MAILS__;
const frag="<style>\n  :host{\n    --primary:#ff8a3d;\n    --primary-dark:#e56f1f;\n    --primary-light:#fff3e8;\n    --accent:#4a9e6b;\n    --accent-light:#eaf6ef;\n    --danger:#e05050;\n    --danger-light:#fdeaea;\n    --ink:#3a3226;\n    --muted:#8a7f6f;\n    --card:#ffffff;\n    --bg:#fdf8f1;\n    --shadow:0 8px 24px rgba(90,60,20,.08);\n    --radius:20px;\n  }\n  *{margin:0;padding:0;box-sizing:border-box;}\n  html{scroll-behavior:smooth;}\n  :host{\n    font-family:\"PingFang SC\",\"Microsoft YaHei\",\"Noto Sans SC\",\"Helvetica Neue\",Arial,sans-serif;\n    background:var(--bg);\n    color:var(--ink);\n    line-height:1.7;\n    padding-bottom:28px;display:block;\n  }\n  .wrap{max-width:560px;margin:0 auto;padding:0 16px;}\n\n  /* ---------- Hero ---------- */\n  .hero{\n    background:linear-gradient(160deg,#ffb377,#ff8a3d 55%,#f2702f);\n    border-radius:0 0 36px 36px;\n    padding:38px 20px 64px;\n    text-align:center;\n    color:#fff;\n    position:relative;\n    overflow:hidden;\n  }\n  .hero::before,.hero::after{\n    content:\"🐾\";position:absolute;font-size:70px;opacity:.14;\n  }\n  .hero::before{top:14px;left:10px;transform:rotate(-20deg);}\n  .hero::after{bottom:30px;right:16px;transform:rotate(25deg);}\n  .badge-qr{\n    display:inline-block;background:rgba(255,255,255,.2);\n    border:1px solid rgba(255,255,255,.45);\n    border-radius:999px;padding:5px 16px;font-size:12.5px;\n    letter-spacing:1px;margin-bottom:16px;\n  }\n  .avatar{\n    width:110px;height:110px;border-radius:50%;overflow:hidden;flex:none;\n    background:#fff;margin:0 auto 12px;\n    display:flex;align-items:center;justify-content:center;\n    font-size:62px;box-shadow:0 10px 26px rgba(0,0,0,.18);\n    border:5px solid rgba(255,255,255,.55);\n  }\n  .avatar img{width:100%;height:100%;object-fit:cover;object-position:center;border-radius:50%;display:none;}\n  .profile-status{display:none;position:fixed;left:16px;right:16px;top:14px;z-index:100;background:#fff;border:1px solid #f2c9a7;border-radius:14px;padding:11px 14px;box-shadow:var(--shadow);text-align:center;font-size:13px;color:var(--primary-dark);}\n  .hero h1{font-size:26px;font-weight:800;letter-spacing:1px;text-shadow:0 2px 6px rgba(0,0,0,.12);}\n  .hero .tags{margin-top:8px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap;}\n  .tag{\n    background:rgba(255,255,255,.24);border-radius:999px;\n    padding:4px 14px;font-size:14px;font-weight:600;\n  }\n\n  /* ---------- Cards & sections ---------- */\n  .card{\n    background:var(--card);border-radius:var(--radius);\n    box-shadow:var(--shadow);padding:22px;margin-top:-42px;position:relative;\n  }\n  .section{margin-top:22px;}\n  .sec-title{display:flex;align-items:center;gap:10px;margin-bottom:12px;}\n  .sec-title .icon{\n    width:34px;height:34px;border-radius:10px;flex:none;\n    display:flex;align-items:center;justify-content:center;font-size:18px;\n  }\n  .sec-title h2{font-size:18px;font-weight:800;}\n  .sec-title .en{font-size:12px;color:var(--muted);font-weight:500;margin-left:auto;}\n  .info-table{width:100%;border-collapse:collapse;}\n  .info-table tr{border-bottom:1px dashed #eee2d2;}\n  .info-table tr:last-child{border-bottom:none;}\n  .info-table th{\n    text-align:left;width:110px;padding:12px 8px 12px 0;\n    color:var(--muted);font-size:14px;font-weight:600;vertical-align:top;\n  }\n  .info-table td{padding:12px 0;font-size:15px;font-weight:600;}\n\n  /* ---------- Lost banner ---------- */\n  .lost-banner{\n    border-radius:16px;padding:16px 18px;margin-bottom:6px;\n    background:var(--danger-light);border:2px dashed var(--danger);\n  }\n  .lost-banner .lb-title{color:var(--danger);font-weight:800;font-size:16px;}\n  .lost-banner .lb-sub{color:#a55;font-size:13px;margin-top:4px;}\n  .lb-btn{\n    display:block;margin-top:10px;width:100%;\n    background:var(--danger);color:#fff;\n    font-size:16px;font-weight:700;padding:13px;border-radius:12px;\n    text-decoration:none;text-align:center;\n    box-shadow:0 6px 14px rgba(224,80,80,.35);\n  }\n\n  .note-box{\n    background:var(--primary-light);border-radius:14px;padding:16px 18px;\n    font-size:14.5px;\n  }\n  .note-box .quote-mark{color:var(--primary);font-size:15px;font-weight:800;}\n\n  .health-grid{display:grid;gap:12px;}\n  .health-item{background:var(--accent-light);border-radius:14px;padding:14px 16px;}\n  .health-item .h-label{font-size:13px;color:var(--accent);font-weight:800;margin-bottom:3px;}\n  .health-item .h-value{font-size:14.5px;font-weight:600;}\n  .health-item.warn{background:#fff6f6;}\n  .health-item.warn .h-label{color:var(--danger);}\n\n  .brand-footer{margin-top:26px;text-align:center;color:var(--muted);font-size:13px;line-height:1.9;}\n  .brand-name{color:var(--primary-dark);font-weight:800;}\n  .cta-btn{\n    display:inline-block;margin-top:12px;padding:13px 34px;\n    background:linear-gradient(135deg,#ffb377,var(--primary));\n    color:#fff;font-weight:800;font-size:16px;border-radius:999px;\n    text-decoration:none;box-shadow:0 8px 18px rgba(255,138,61,.4);\n  }\n\n  @media (max-width:400px){\n    .hero h1{font-size:22px;}\n    .info-table th{width:95px;}\n  }\n\n:host{font-size:14px;} .hero{padding-top:40px;border-radius:28px 28px 36px 36px;} .brand-footer{padding-bottom:10px;} .profile-status{display:none!important;} @media(max-width:700px){.hero{border-radius:22px 22px 30px 30px;} .hero h1{font-size:22px;} .info-table th{width:95px;}}</style>\n\n\n<header class=\"hero\">\n  <div class=\"badge-qr\">📌 宠物电子档案 · 二维码宠物牌</div>\n  <div class=\"avatar\" style=\"border:0\"><span id=\"avatarDefault\" style=\"width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#fff\"><img src=\"data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7\" alt=\"Lucky 的白底照片\" style=\"display:block;width:100%;height:100%;object-fit:cover;object-position:center;border-radius:0;background:#fff\"></span><img id=\"avatarImage\" alt=\"宠物照片\"></div>\n  <h1 id=\"heroTitle\">🐾 Lucky 的萌宠档案</h1>\n  <div class=\"tags\">\n    <span class=\"tag\" id=\"tagColor\">五红特征：嘴、鼻、眼睑、爪和肛门呈红色</span>\n    <span class=\"tag\" id=\"tagGender\">男孩 ♂</span>\n    <span class=\"tag\" id=\"tagNeutered\">已绝育 ✂️</span>\n  </div>\n</header>\n\n<div class=\"wrap\">\n\n  \n  <div class=\"card\">\n    <div class=\"lost-banner\">\n      <div class=\"lb-title\">🚨 紧急求助：我走丢了！</div>\n      <div class=\"lb-sub\">请点击下方按钮联系我的主人</div>\n      <a class=\"lb-btn\" href=\"#emergency\">⚠️ 我找到了 <span id=\"bannerName\">Lucky</span>，点这里联系主人</a>\n    </div>\n  </div>\n\n  \n  </div>";
// Decode out of view, then paint the original square crop and portrait as one frame.
// The next notification uses the same pixels, even when iOS evicts the source images.
const scene='<div class="lucky-frame"></div>';
const faceURL=dog.match(/src="([^"]+)"/)[1];
let luckyFrame=null,preparingPhoto=null;
async function loadTourImage(src){
 const img=new Image();
 img.decoding='async';
 await new Promise((ok,fail)=>{img.onload=ok;img.onerror=fail;img.src=src});
 try{await img.decode()}catch(_){}
 return img;
}
const tourFace=loadTourImage(faceURL).catch(()=>null);
function prepareLucky(){
 if(preparingPhoto)return preparingPhoto;
 preparingPhoto=Promise.all([loadTourImage('/assets/tour-lucky-base.webp'),tourFace]).then(([photo,face])=>{
  if(!face)throw Error('Portrait unavailable');
  const frame=document.createElement('canvas'),size=Math.min(1200,photo.naturalWidth,photo.naturalHeight);
  frame.width=frame.height=size;frame.className='tour-photo';frame.setAttribute('role','img');frame.setAttribute('aria-label','LUCKY · 8TSUN8 NFC');
  const ctx=frame.getContext('2d'),side=Math.min(photo.naturalWidth,photo.naturalHeight);
  ctx.drawImage(photo,(photo.naturalWidth-side)/2,(photo.naturalHeight-side)/2,side,side,0,0,size,size);
  ctx.translate(size*.386,size*.55);ctx.rotate(-Math.PI/180);
  const ratio=size*.22/Math.max(face.naturalWidth,face.naturalHeight),w=face.naturalWidth*ratio,h=face.naturalHeight*ratio;
  ctx.shadowColor='#64123277';ctx.shadowOffsetX=-size/350;ctx.shadowOffsetY=2*size/350;ctx.shadowBlur=size/350;
  ctx.drawImage(face,-w/2,-h/2,w,h);
  ctx.shadowColor='#321b12';ctx.shadowOffsetX=0;ctx.shadowOffsetY=size/350;ctx.shadowBlur=0;
  ctx.drawImage(face,-w/2,-h/2,w,h);
  luckyFrame=frame;
 }).catch(()=>{
  // Keep a complete, readable tag available if either of the photo assets fails.
  const fallback=new Image();fallback.alt='LUCKY · 8TSUN8 NFC';fallback.className='tour-photo';
  fallback.style.objectFit='contain';fallback.src='/assets/lucky-custom-pet-tag-front.webp';
  return fallback.decode().catch(()=>{}).then(()=>{luckyFrame=fallback});
 });
 return preparingPhoto;
}
const nfcMark='<svg aria-hidden="true" viewBox="0 0 36 36"><path stroke="white" fill="none" stroke-width="2.3" stroke-linecap="round" d="M10 15q2 3 0 6M14 13q3 5 0 10M18 11q4 7 0 14M22 8q5 10 0 20"/></svg>';
const nfcAlert='<button type="button" class="tour-toast nfc-alert" data-jump="2">'+nfcMark+
 '<span><b>'+bi('偵測到 NFC 標籤','NFC Tag Detected')+'</b>'+bi('打開「8tsun8.com」連結','Open “8tsun8.com” link')+'</span>'+
 '<span class="nfc-time">'+bi('現在','now')+'</span></button>';
const updateDemo={saved:false,values:{},open:-1,photo:''};
function showEditor(body,en){
 const {saved,values:v}=updateDemo;
 const tr=(zh,eng)=>en?eng:zh;
 const lang=saved&&v.lang?v.lang==='en':en;
 const t=(zh,eng)=>lang?eng:zh;
 const groups=[
 [t('寵物資料','Pet details'),[
 ['photo',t('寵物照片','Pet photo')],
 ['breed',t('品種','Breed'),t('中華田園犬','Chinese village dog')],
 ['sex',t('性別','Sex'),'male',{male:t('男孩','Male'),female:t('女孩','Female')}],
 ['birth',t('出生日期','Date of birth'),'2023-11-14','date'],
 ['coat',t('毛色與特徵','Coat & markings'),t('紅棕色','Red-brown')]]],
 [t('聯絡方式','Contacts'),[
 ['owner',t('主人稱呼','Owner name'),'Simon'],
 ['phone',t('主人電話','Owner phone'),'12345678','tel'],
 ['backup',t('備用聯絡人','Backup contact'),'Alex'],
 ['backupPhone',t('備用電話','Backup phone'),'12345679','tel'],
 ['area',t('常在地區','Usual area'),t('九龍','Kowloon')]]],
 [t('健康與生活','Health & care'),[
 ['fixed',t('絕育情況','Neuter status'),'yes',{yes:t('已絕育','Neutered'),no:t('未絕育','Not neutered')}],
 ['diet',t('飲食、過敏與健康提醒','Diet, allergies & health'),t('對雞肉過敏','Allergic to chicken')],
 ['traits',t('性格及相處提示','Temperament & handling'),t('慢熱，請輕聲說話。','Shy. Please speak softly.')],
 ['vet',t('獸醫診所','Vet clinic'),t('示範動物診所','Demo Vet Clinic')],
 ['vetPhone',t('診所電話','Clinic phone'),'12345670','tel']]],
 [t('留言與設定','Message & settings'),[
 ['message',t('給拾獲者的話','Message for the finder'),t('請陪我等主人來接我。','Please stay with me.')],
 ['lang',t('掃描時顯示的語言','Language when scanned'),'',{'':tr('跟隨目前語言','Use current language'),'zh':'繁體中文',en:'English'}]]]
 ];
 const stop=()=>{paused=true;clearTimeout(timer);pause.textContent='▶';pause.setAttribute('aria-label','播放 Play')};
 body.innerHTML='<div class="up-card"><div class="up-head">'+dog+'<div><b>Lucky</b><div>'+(saved?t('掃描後看到的檔案','What the finder sees'):tr('編輯 NFC 寵物檔案','Edit NFC pet profile'))+'</div></div></div><div class="up-list"></div><button type="button" class="up-save">'+(saved?tr('再次編輯','Edit again'):tr('儲存並預覽掃描結果','Save & preview profile'))+'</button></div>';
 const list=body.querySelector('.up-list'),pic=body.querySelector('.up-head img'),original=pic.src;
 pic.src=updateDemo.photo||original;
 body.onpointerdown=body.onfocusin=stop;
 const add=(parent,tag,str='')=>{const el=document.createElement(tag);el.textContent=str;parent.append(el);return el};
 groups.forEach(([name,items],idx)=>{
  const section=add(list,saved?'section':'details');
  if(!saved){
   const summary=add(section,'summary',name);
   add(summary,'span',String(items.length));
   section.open=updateDemo.open===idx;
   summary.onclick=e=>{
    e.preventDefault();stop();
    const opening=!section.open;
    list.querySelectorAll('details').forEach(d=>d.open=false);
    section.open=opening;updateDemo.open=opening?idx:-1;
    if(opening&&summary.getBoundingClientRect().top<80)summary.scrollIntoView({block:'center'});
   };
  }else add(section,'strong',name);
  for(const [key,title,initial,kind] of items){
   const val=v[key]??initial,select=typeof kind==='object';
   if(saved){
    if(key==='lang'||key==='photo'||!val.trim())continue;
    const row=add(section,'div',title);
    add(row,'div',kind==='date'?TsunBirthDate.format(val,lang):select?kind[val]:val).className='up-value';
    continue;
   }
   if(key==='photo'){
    const label=add(section,'label',tr('更換照片（僅供預覽）','Change photo (local preview)'));
    label.className='up-photo';const file=add(label,'input');file.type='file';file.accept='image/*';
    file.onchange=()=>{
     const f=file.files[0];if(!f)return;
     const url=URL.createObjectURL(f),test=new Image();
     test.onload=()=>{if(updateDemo.photo)URL.revokeObjectURL(updateDemo.photo);updateDemo.photo=url;body.querySelector('.up-head img').src=url};
     test.onerror=()=>{URL.revokeObjectURL(url);file.value='';label.firstChild.textContent=tr('請另選一張照片','Please choose another photo')};
     test.src=url;
    };
    continue;
   }
   const label=add(section,'label',title);
   const input=add(label,select?'select':'input');input.autocomplete='off';
   if(select){
    if(key!=='lang')input.add(new Option('—',''));
    for(const [id,txt] of Object.entries(kind))input.add(new Option(txt,id));
   }else{input.type=kind||'text';input.maxLength=500}
   input.value=val;input.oninput=input.onchange=()=>{v[key]=input.value};
   if(kind==='date')TsunBirthDate.attach(input);
  }
  if(saved&&section.childElementCount===1)section.remove();
 });
 body.querySelector('.up-save').onclick=()=>{stop();updateDemo.saved=!saved;updateDemo.open=-1;draw(6);swipePanel.scrollIntoView({block:"start"})};
}
const steps=[
[scene,bi('拾獲者用手機輕碰狗牌','Tap the tag'),bi('將手機頂端靠近狗牌。','Hold the top of your phone near the tag.')],
[scene+nfcAlert,bi('點開 NFC 通知','Open the NFC notification'),bi('點開通知即可查看檔案，留空的項目不會顯示。','Tap to view the profile. Blank fields stay hidden.')],
['',bi('拾獲者看到寵物檔案','The finder sees the profile'),bi('可直接致電主人，或選擇分享大概位置。','The finder can call you or share their approximate location.')],
['',bi('主人收到第一封電郵','Your first email'),bi('有人開啟了檔案，這封電郵未附位置。','The profile has been opened. No location is included.')],
['',bi('拾獲者選擇分享位置','The finder chooses to share'),bi('只有在對方同意後，才會分享手機的大概位置。','Sharing the phone’s approximate location requires permission.')],
['',bi('主人收到第二封電郵','Your second email'),bi('內附地圖連結、定位時間與估計誤差。','Includes a map link, the time and estimated accuracy.')],
['',bi('免費無限次更新 NFC 檔案','Unlimited free NFC profile updates'),bi('隨時修改資料，無需更換狗牌。','Edit anytime. No new tag needed.')]];
function present(n){
 const el=q('.lt-phone'),en=document.documentElement.lang.startsWith('en');
 el.className='lt-phone '+(n<2?'tour-shot':n===6?'up-demo':'');
 demo.querySelector('h2').innerHTML=n===6?bi('隨時更新寵物檔案','Update your pet’s profile anytime'):bi('如果有人遇見了你的寵物…','If someone finds your pet…');
 const keepPhoto=n<2&&el.contains(luckyFrame)&&el.querySelector('.lucky-frame');
 if(keepPhoto){
  el.querySelector('.nfc-alert')?.remove();
  if(n===1)el.firstElementChild.insertAdjacentHTML('beforeend',nfcAlert);
 }else{
  el.innerHTML='<div class="lt-screen">'+steps[n][0]+'</div>';
  if(n<2)el.querySelector('.lucky-frame').append(luckyFrame);
 }
 const body=el.firstElementChild;
 if(n===6){showEditor(body,en)}else if(n===2||n===4){
 const card=document.createElement('div');body.append(card);
 const sr=card.attachShadow({mode:'open'});
 sr.innerHTML=frag+'<style>:host{display:block;font-family:Arial,sans-serif;color:#203f4d}.hero{background:linear-gradient(#ee8bb5 48%,#fff 48%)!important;padding:10px 0 6px!important;border-radius:0!important;color:#203f4d!important}.hero h1{font-size:17px!important;letter-spacing:0!important;margin:4px 0!important;color:#203f4d!important}.hero .avatar{margin:5px auto!important;width:69px!important;height:69px!important}.hero .avatar{display:grid!important;place-items:center!important;padding:0!important;box-sizing:border-box!important}.hero .avatar img{width:55px!important;height:55px!important;object-fit:contain!important;object-position:center!important;display:block!important;margin:0!important;border-radius:0!important;transform:translate(-0.55px,0.32px)!important}.tags{margin:2px!important;gap:3px!important}.tag,.badge-qr{font-size:11px!important;padding:3px 6px!important;margin:0!important}.wrap{padding:5px 9px!important;margin:0!important}.card{padding:0!important;margin:0!important}.lost-banner{padding:10px!important;margin:0!important;border-radius:14px!important}.lb-title{font-size:14px!important}.lb-sub{margin:4px 0!important;font-size:12px!important;line-height:1.35}button{width:100%;font:bold 12px Arial;padding:10px 4px;border:0;border-radius:9px;margin-top:5px;background:#de5252;color:white;cursor:pointer}button+button{background:#225469}</style>';
 const get=x=>sr.querySelector(x);
 get('.avatar').innerHTML=dog;get('.badge-qr').textContent=en?'NFC pet profile · Demo':'NFC 寵物檔案 · 示範';
 get('h1').textContent=en?'🐾 Your Pet’s profile':'🐾 你的寵物檔案';
 get('#tagColor').textContent=en?'Red-brown':'紅棕色';get('#tagGender').textContent=en?'Male ♂':'男孩 ♂';get('#tagNeutered').textContent=en?'Neutered':'已絕育';
 get('.lb-title').textContent=en?'🚨 I’m lost — please help!':'🚨 緊急求助：我走丟了！';
 get('.lb-sub').textContent=en?'Call my owner or share your approximate location.':'請致電我的主人，或分享你的大概位置。';
 get('.lb-btn').remove();const phone=document.createElement('button'),share=document.createElement('button');
 phone.textContent=en?'⚠️ I found Lucky · Call the owner':'⚠️ 我找到了 Lucky，致電主人';share.textContent=en?'Share my location with the owner':'分享位置給主人';get('.lost-banner').append(phone,share);
 phone.onclick=()=>{paused=true;clearTimeout(timer);pause.textContent='▶';phone.textContent=en?'Demo only · No call placed':'示範模式 · 不會撥出電話'};
 share.onclick=()=>{paused=true;draw(4)};
 if(n===4)body.insertAdjacentHTML('beforeend','<div class="tour-shade"><div><b>'+bi('允許 www.8tsun8.com 使用你的位置？','Allow www.8tsun8.com to use your location?')+'</b><p>'+bi('示範畫面，不會取得真實位置。','Demo only. Your location stays private.')+'</p><button data-jump="5">'+bi('允許一次','Allow Once')+'</button><button data-deny>'+bi('不允許','Don’t Allow')+'</button></div></div>');
 if(n===4)body.querySelector('[data-deny]').onclick=()=>{paused=true;denied=true;draw(2)};
 if(denied){
   share.textContent=en?'Try sharing my location again':'重試分享位置';
   get('.lb-sub').textContent=en?'Allow location access, then retry.':'請允許定位後重試。';
 }
 }else if(n===3||n===5){
 const mail=mails[en?0:1][n===3?0:1];
 body.innerHTML='<div class="tour-mail"><div class="tour-head"><span>'+bi('收件箱','Inbox')+'</span><span>'+(n===3?'14:31':'14:32')+'</span></div>'+mail.html+'</div><div class="tour-toast tour-arrive"><b>✉ &nbsp; 8TSUN8 PET TAG</b>'+mail.subject+'</div>';
 for(const link of body.querySelectorAll('a')){link.target='_blank';link.rel='noopener noreferrer';link.onclick=()=>{paused=true;clearTimeout(timer);pause.textContent='▶'};}
 }
 body.querySelectorAll('[data-jump]').forEach(btn=>btn.onclick=()=>{paused=true;draw(+btn.dataset.jump)});
}
demo.innerHTML='<small>8TSUN8 &nbsp; / &nbsp; NFC</small><h2>'+bi('如果有人遇見了你的寵物…','If someone finds Your Pet…')+'</h2><div class="lt-show"><button type="button" class="lt-pause"></button><div class="lt-phone tour-shot"></div><div class="lt-step"></div><div class="lt-note"></div><div class="lt-dots">'+steps.map((s,i)=>'<button type="button" aria-label="Step '+(i+1)+'"></button>').join('')+'</div><small>'+bi('功能示範 · 模擬資料','DEMO · SAMPLE DATA')+'</small></div><br><h2>'+bi('主人會收到甚麼？','What reaches you?')+'</h2><div class="lt-mails"><article>'+icon(4)+'<small>01 · 8TSUN8 PET TAG</small><b>'+bi('有人查看了你家寵物的檔案','Someone viewed your pet’s profile')+'</b>'+bi('有人透過狗牌開啟檔案時，你就會收到電郵，即使對方沒有分享位置。','You get an email when the profile opens, even if the finder chooses not to share a location.')+'</article><article>'+icon(3)+'<small>02 · 8TSUN8 PET TAG</small><b>'+bi('有人分享了大概位置','A finder shared a location')+'</b>'+bi('對方同意分享後，你會再收到一封電郵，內附地圖連結、時間及估計誤差。','With the finder’s permission, a second email includes a map link, time and estimated accuracy.')+'</article></div><p class="lt-fine">'+bi('位置來自拾獲者的手機，準確度視乎裝置及周圍環境而定。狗牌不提供即時 GPS 追蹤。','Accuracy depends on the finder’s phone and surroundings. The tag does not provide live GPS tracking.')+'</p>';
q('.ts-journey-opening').after(demo);
let i=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches,visible=false,timer;
const dots=[...demo.querySelectorAll('.lt-dots button')],pause=q('.lt-pause');
let denied=false,sceneLoaded=false,drawTicket=0;
const warmPhoto=new IntersectionObserver(entries=>{
 if(entries.some(e=>e.isIntersecting)){warmPhoto.disconnect();prepareLucky()}
},{root:q('#tsunEnterGate'),rootMargin:'680px 0px'});
warmPhoto.observe(q('.lt-show'));
function draw(n){
 if(n!==2)denied=false;
 if(n!==6)updateDemo.saved=false;
 i=n;clearTimeout(timer);
 const ticket=++drawTicket;
 if(n<2&&!luckyFrame&&(visible||n!==0||sceneLoaded)){
  prepareLucky().then(()=>{if(drawTicket===ticket)draw(n)});
  return;
 }
 // Lay out the caption and dots immediately, but insert the photo only
 // when the tour is in view or the visitor explicitly selects a step.
 if(visible||n!==0)sceneLoaded=true;
 if(sceneLoaded)present(i);
 if(n===6&&updateDemo.saved){
   q('.lt-step').innerHTML=bi('✓ 已更新示範檔案','✓ Demo profile updated');
   q('.lt-note').innerHTML=bi('狗牌網址不變。下次掃描即可看到最新資料。','Same tag, same link. The next tap shows the latest details.');
 }else if(denied){
   q('.lt-step').innerHTML=bi('尚未分享位置','Location not shared');
   q('.lt-note').innerHTML=bi('可在設定中允許瀏覽器使用定位後重試，或直接致電主人。','Allow location in browser settings and retry, or call the owner.');
 }else{q('.lt-step').innerHTML=steps[i][1];q('.lt-note').innerHTML=steps[i][2]}dots.forEach((b,j)=>b.setAttribute('aria-current',j===i));pause.textContent=paused?'▶':'Ⅱ';pause.setAttribute('aria-label',paused?'播放 Play':'暫停 Pause');scheduleTour()}
function scheduleTour(){
 clearTimeout(timer);
 if(visible&&!paused&&!document.hidden&&(i>1||luckyFrame))timer=setTimeout(()=>draw((i+1)%steps.length),[2700,2900,4800,6500,4300,8500,9000][i]);
}
const swipePanel=q('.lt-show');
function openUpdates(){
 paused=true;draw(6);
 swipePanel.scrollIntoView({block:innerHeight<710?'start':'center',behavior:motionOK()?'smooth':'instant'});
}
function motionOK(){return !matchMedia('(prefers-reduced-motion: reduce)').matches}
q('.ts-home-tag-price .tag-includes')?.addEventListener('click',openUpdates);
if(tsunHomeEntry.searchParams.get('show')==='updates')window.addEventListener('load',()=>requestAnimationFrame(openUpdates),{once:true});
swipePanel.style.scrollMarginTop='76px';swipePanel.style.touchAction='pan-y pinch-zoom';
let tourStart=null;
swipePanel.addEventListener('touchstart',e=>{
 if(e.touches.length!==1){tourStart=null;scheduleTour();return}
 const t=e.touches[0];
 tourStart={x:t.clientX,y:t.clientY,id:t.identifier};
 clearTimeout(timer);
},{passive:true});
swipePanel.addEventListener('touchcancel',()=>{tourStart=null;scheduleTour()},{passive:true});
swipePanel.addEventListener('touchend',e=>{
 const start=tourStart;
 tourStart=null;
 if(!start)return;
 const t=e.changedTouches[0];
 if(!t||t.identifier!==start.id||e.touches.length){scheduleTour();return}
 const dx=t.clientX-start.x,dy=t.clientY-start.y;
 if(Math.abs(dx)<36||Math.abs(dx)<1.5*Math.abs(dy)){scheduleTour();return}
 if(e.cancelable)e.preventDefault();
 paused=true;
 draw((i+(dx<0?1:-1)+steps.length)%steps.length);
},{passive:false});
pause.onclick=()=>{paused=!paused;pause.textContent=paused?'▶':'Ⅱ';pause.setAttribute('aria-label',paused?'播放 Play':'暫停 Pause');scheduleTour()};dots.forEach((b,j)=>b.onclick=()=>{paused=true;draw(j)});
[...row.children].forEach((b,j)=>b.onclick=()=>{demo.scrollIntoView({block:'start'});draw([0,2,2,4][j])});
new IntersectionObserver(([e])=>{visible=e.isIntersecting;if(visible&&!sceneLoaded)draw(i);else scheduleTour()},{threshold:.25}).observe(q('.lt-show'));new MutationObserver(()=>draw(i)).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});document.addEventListener('visibilitychange',scheduleTour);demo.querySelectorAll('.lt-mails article').forEach((box,j)=>{const btn=document.createElement('button');btn.innerHTML=bi('查看電郵範例 ↗','View sample email ↗');btn.style.cssText='display:block;margin-top:12px;text-decoration:underline;font-weight:bold';btn.onclick=()=>{paused=true;draw(j?5:3);demo.scrollIntoView({block:'start'})};box.append(btn)});draw(0);
})();
</script>"""
    import subprocess
    previews = subprocess.check_output(['node','scripts/scan-mail-demo.cjs'], text=True)
    face = re.search(r"""const dog='<img src="([^"]+)" """,tour).group(1)
    tour = tour.replace('__MAILS__',previews.replace('__PET_FACE__',face))
    # One cacheable file for Lucky's portrait in the photo, profile and emails.
    tour = data_uri.sub(lambda m: media_url(m[2],suffixes[m[1]]),tour)
    from stable_media import optimize_media
    page = optimize_media(page, replace_once)
    from review_profile import install_review
    page = install_review(page, (output / 'lucky88.html').read_text(), replace_once)
    trial = page.replace("tsun-home-feedback.js\"","tsun-home-feedback.js?v=1215live\"").replace("</body>",tour+"</body>")
    controls = ''.join('<script>\n' + Path('scripts', name).read_text(encoding='utf-8') + '\n</script>'
                       for name in ('mobile-floating.js', 'mobile-draft.js'))
    (output / "index.html").write_text(replace_once(trial, '</body>', controls+'</body>'), encoding="utf-8")
    if not preview:
        return
    checkout_preview = trial.replace("</body>", controls + payment_entry + "</body>")
    (output / "payment-preview.html").write_text(checkout_preview, encoding="utf-8")
    # Compare the standard same-tab iOS Universal Link on a physical phone.
    (output / "payment-universal-preview.html").write_text(
        replace_once(checkout_preview, f' data-app-link="{CHAT_APP_URL}"', ''), encoding="utf-8"
    )
    (output / "order-preview.html").write_text(paid_preview(face), encoding="utf-8")
    # The preview uses the same public renderer without fetching a customer or sending a scan.
    sample_scan = """const en = profileParams.get('lang')==='en';
const demo = {pet_name:'LUCKY',profile_language:en?'en':'zh-Hant',photo_data:'__DOG__',
 breed:en?'Chinese Village Dog':'中華田園犬',owner_name:'SIMON',owner_phone:'+852 1234 5678',base_variant:'pink6'};
if(profileParams.get('details')==='1') Object.assign(demo,{
 gender:'male',birth_date:'2023-11-14',coat_marks:en?'Red-brown':'紅棕色',
 personality:en?'I’m shy. Please approach slowly.':'我有點膽小，請慢慢靠近我。',
 owner_message:en?'Please call me if you find Lucky. Thank you!':'如果你見到 Lucky，請致電給我，謝謝你！'});
applyProfile(demo);
document.querySelector('.badge-qr').textContent=en?'8TSUN8 · NFC preview':'8TSUN8 · NFC 預覽';
const panel=document.getElementById('share-scan');
panel.hidden=false;
panel.querySelector('button').textContent=en?'Share my location with the owner':'分享位置給主人';
function demoOnly(event){
 event.preventDefault();
 panel.querySelector('[role="status"]').textContent=en?'Preview only. No calls, location requests or emails.':'僅供預覽，不會撥號、取得位置或寄出電郵。';
}
document.querySelectorAll('a[href^="tel:"], #share-scan button').forEach(el=>el.addEventListener('click',demoOnly));"""
    scan = replace_once((output / 'lucky88.html').read_text(), "loadLockedProfile().catch(() => showStatus(profileCopy['zh-Hant'].unavailable));", sample_scan.replace('__DOG__',face))
    (output / 'scan-preview.html').write_text(scan.replace('</head>','<meta name="robots" content="noindex"></head>'),encoding='utf-8')
    # Isolated preview only. Use the existing scan renderer and its inert actions.
    for filename in ['owner-demo.html','owner-demo.js']:
        shutil.copyfile(Path('scripts') / filename, output / filename)
    (output / 'owner-face.webp').write_bytes(base64.b64decode(face.split(',')[1]))
    saved_scan = replace_once(scan, 'applyProfile(demo);', """
const saved = JSON.parse(localStorage.getItem('tsun.demo.public') || '{}');
const prefs = localStorage.getItem('tsun.demo.lang') || 'zh-Hant';
const sample = {pet_name:'Lucky',owner_name:'Simon',owner_phone:'+852 1234 5678',base_variant:'green1',photo_data:'/owner-face.webp',...saved};
sample.profile_language = saved.profile_language || prefs;
if (!('breed' in saved)) sample.breed = sample.profile_language==='en'?'Chinese Village Dog':'中華田園犬';
applyProfile(sample);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
window.addEventListener('storage',e=>{if(e.key==='tsun.demo.public')location.reload()});
""")
    saved_scan = saved_scan.replace("const en = profileParams.get('lang')==='en';","const en = (JSON.parse(localStorage.getItem('tsun.demo.public')||'{}').profile_language||localStorage.getItem('tsun.demo.lang'))==='en';")
    saved_scan = saved_scan.replace('</head>','<meta name="robots" content="noindex,nofollow"></head>')
    (output / 'lucky-nfc.html').write_text(saved_scan, encoding='utf-8')
    # A preview-only copy of the owner UI, with no network adapter or private data.
    owner_source = Path('scripts/owner.js').read_text()
    owner_sample = owner_source[:owner_source.index("async function request(")] + """
const demoPet={pet_name:'Lucky',owner_name:'Simon',owner_phone:'12345678',breed:t('中華田園犬','Chinese village dog'),gender:'male',birth_date:'2023-11-14',coat_marks:t('紅棕色','Red-brown'),backup_owner_name:'Alex',backup_phone:'12345679',location:t('九龍','Kowloon'),neutered:'neutered',diet:t('對雞肉過敏','Allergic to chicken'),personality:t('慢熱','Shy'),clinic:t('示範動物診所','Demo Vet Clinic'),clinic_phone:'12345670',owner_message:t('請陪我等主人來接我。','Please stay with me.')};
const demoState={pet:JSON.parse(sessionStorage.getItem('owner.sample')||'null')||demoPet,email:'demo@example.com',slug:'lucky',links:[{slug:'lucky',name:'Lucky',url:'/owner-result.html'}],order:{stage:2}};
async function request(action,payload={}){
 if(action==='save')demoState.pet={...demoState.pet,...payload.data};
 if(action==='logout'){sessionStorage.removeItem('owner.sample');return}
 if(!['save','read'].includes(action))throw Error('invalid');
 sessionStorage.setItem('owner.sample',JSON.stringify(demoState.pet));
 return demoState;
}
""" + owner_source[owner_source.index("async function run("):]
    owner_sample=owner_sample.replace("query.get('staff')==='1'","false").replace("query.get('order')||''","'DEMO-1216'").replace("'/assets/8tsun8-icon.png'","'/owner-face.webp'").replace("t('主人專區','Owner access')","t('僅供試用 · 請填虛構資料','Demo · Use sample data only')").replace("form.elements.email.oninput","form.elements.email.readOnly=true;form.elements.email.oninput").replace('已更新，原有 NFC 網址保持不變。','示範已儲存，僅限此分頁。').replace('Saved. Your NFC link is unchanged.','Demo saved in this tab only.').replace("target=\"_blank\"","")
    owner_sample=owner_sample.replace("僅供主人接收通知，拾獲者看不到。更改後須驗證新地址。登入仍使用下單電郵。","試用時無法更改電郵，正式使用時須驗證新地址。").replace("Hidden from finders. Verify a new address before saving. Your original order email remains your login.","Email changes are disabled in this demo. Owners must verify a new address.")
    (output/'owner-sample.js').write_text(owner_sample)
    (output/'owner-sample.html').write_text(Path('scripts/owner.html').read_text().replace('/owner.js','/owner-sample.js'))
    (output/'owner-result.html').write_text(saved_scan.replace('localStorage','sessionStorage').replace('tsun.demo.public','owner.sample'))
    demo_entry = """<script>
window.addEventListener('load',()=>{
 const en=tsunHomeEntry.searchParams.get('lang')==='en';
 TsunI18n.setLocale(en?'en':'zh-Hant');
 document.getElementById('tsunEnterBtn').click();
 Object.assign(state,{petName:'LUCKY',ownerName:'SIMON',ownerPhone:'12345678',ownerCountry:'HK',selectedBreedKey:'native-medium',selectedBreedColor:'红棕',baseVariant:'pink6'});
 syncNfcBreedFromSelection();
 openNfcDraft(false);
 document.addEventListener('click',event=>{
   if(!event.target.closest('#nfcReviewConfirm'))return;
   event.preventDefault();event.stopImmediatePropagation();closeNfcReview();
   toast(TsunI18n.locale==='en'?'Preview complete. No order was placed.':'預覽完成，未建立訂單。');
 },true);
},{once:true});
</script>"""
    (output / "nfc-preview.html").write_text(trial.replace('</body>',demo_entry+'</body>'),encoding='utf-8')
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
    mail_view = """<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>8TSUN8 · Email preview</title><style>body{background:#f6f8fa;margin:0 auto;color:#203f4d;font:15px system-ui;text-align:center;padding:18px 12px 48px}main{max-width:940px;margin:auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(330px,100%),1fr));gap:20px}article{border:1px solid #e5edf1;background:white;border-radius:22px;padding:14px;text-align:left;box-shadow:0 6px 16px #1a354307}header{font-weight:bold;font-size:19px;letter-spacing:3px;margin:8px}button{font:inherit;border-radius:22px;background:#224959;color:white;border:0;padding:9px 19px;margin:6px 0 18px}p{color:#58707b;font-size:13px}h3{margin:6px 0;font-size:16px}</style><header>8TSUN8</header><p id="hint"></p><button id="lang"></button><main></main><script>
const emails=__MAILS__;let en=location.search.includes('lang=en');
function render(){document.documentElement.lang=en?'en':'zh-Hant';document.querySelector('#hint').textContent=en?'Sample emails · No messages sent':'示範電郵 · 未發送任何郵件';document.querySelector('button').textContent=en?'切換中文':'View in English';document.querySelector('main').innerHTML=emails[en?0:1].map((m,i)=>'<article><h3>'+m.subject+'</h3><p>8TSUN8 PET TAG · 14:3'+(1+i)+'</p>'+m.html+'</article>').join('')}
document.querySelector('button').onclick=()=>{en=!en;render()};render();
</script></html>"""
    (output / "mail-preview.html").write_text(mail_view.replace('__MAILS__',previews.replace('__PET_FACE__',face)),encoding='utf-8')
    (output / "tag-preview.html").write_text(trial.replace("</body>",sample+"</body>"),encoding="utf-8")

install_nfc_tour(page)

from customer_copy import apply as apply_customer_copy
apply_customer_copy(output, preview)

for filename in ('owner.html','owner.js'):
    shutil.copyfile(Path('scripts') / filename, output / filename)
portal = output / 'merchant-portal.html'
portal.write_text(portal.read_text().replace('review.js?v=insights1','review.js?v=owner1'))
home = output / 'index.html'
source = replace_once(home.read_text(), 'function openNfcDraft(paid=false){', '''function openNfcDraft(paid=false){
  if(paid&&currentOrder?.cloudProfile?.publicUrl&&!currentOrder.isDemo&&!MERCHANT_ORDER_MODE&&!PROFILE_PREVIEW_MODE){
    location.assign('/owner.html?view=profile&lang='+paymentRecoveryCopy('zh-Hant','en')+'&order='+encodeURIComponent(currentOrder.id));return;
  }''')
source = replace_once(source,'if(!currentOrder.cloudProfile||currentOrder.profileNeedsReplacement)currentOrder.cloudProfile=', 'if(!currentOrder.cloudProfile)currentOrder.cloudProfile=')
from owner_navigation import navigation, shared_calendar
source = navigation(shared_calendar(source, output, preview))
source=replace_once(source,'<p class="ts-journey-eyebrow">MADE JUST FOR YOUR PET</p>','')
start=source.index('<div class="home-feedback"')
end=source.index('</small>',source.index('id="feedback-home-status"',start))+len('</small>')
actions=source[start:end]
source=source[:start]+source[end:]
source=replace_once(source,'<button id="tsunWaveToggle"', '<div class="ts-wave-actions">'+actions+'</div><button id="tsunWaveToggle"')
source=replace_once(source,'</head>',"""<style>
#tsunEnterGate .ts-home-tag-price{font-size:clamp(21px,2.2vw,27px);margin-top:10px}
#tsunEnterGate .tag-includes{font:inherit;letter-spacing:0;margin:4px auto 0;padding:4px 5px;background:none;border:0;color:#205f5b;cursor:pointer;pointer-events:auto;font-weight:550;font-size:clamp(12px,3.3vw,15px);line-height:1.45}
#tsunEnterGate .tag-includes:after{content:' ›';font-weight:bold}
#lt-demo .lt-phone.up-demo{width:min(100%,370px);height:auto!important;max-height:none!important;background:white;border:0;padding:0;border-radius:22px;box-shadow:0 7px 22px #19465612}
#lt-demo .up-demo:before{display:none}
#lt-demo .up-demo .lt-screen{height:auto;overflow:visible}
#lt-demo .up-card{padding:16px 17px;text-align:left;display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;height:auto;color:#1e444a}
#lt-demo .up-head{display:flex;align-items:center;gap:12px;font-weight:600;font-size:14px;color:#15665b}
#lt-demo .up-head img{width:58px!important;height:58px!important;margin:0!important;padding:4px;background:#e0f6ed;border-radius:50%;box-sizing:border-box}
#lt-demo .up-head b{font-size:21px;color:#1e414c}
#lt-demo .up-card{gap:12px}
#lt-demo .up-head img{object-fit:cover}
#lt-demo .up-list{position:relative;overflow:visible;padding:1px}
#lt-demo .up-list details,#lt-demo .up-list section{background:#f2f9f8;border:1px solid #dcedeb;border-radius:14px;padding:0 12px;margin:0 0 7px;text-align:left}
#lt-demo .up-list summary{display:flex;align-items:center;cursor:pointer;min-height:51px;font-size:15px;font-weight:650;color:#1d4651;gap:6px;list-style:none}
#lt-demo .up-list summary::-webkit-details-marker{display:none}
#lt-demo .up-list summary span{margin-left:auto;color:#177465;font-size:13px;background:#def1ec;padding:1px 7px;border-radius:12px}
#lt-demo .up-list summary:after{content:'+';font-size:20px;color:#19695e}
#lt-demo .up-list details[open] summary:after{content:'−'}
#lt-demo .up-list label,#lt-demo .up-list section>div{display:block;margin:0 0 12px;font-size:13px;font-weight:600;line-height:1.4}
#lt-demo .up-list select,#lt-demo .up-list input,#lt-demo .up-value{display:block;width:100%;min-width:0;box-sizing:border-box;margin:4px 0 0;height:43px;padding:0 9px;border-radius:10px;border:1px solid #d3e5e7;background:white;color:#203f4d;font:400 16px/1.3 system-ui}
#lt-demo .up-list .up-photo{position:relative;display:block;background:white;border:1px solid #d3e5e7;color:#11695f;text-align:center;padding:12px 4px;border-radius:10px;font-size:14px;cursor:pointer}
#lt-demo .up-list .up-photo:focus-within{outline:2px solid #11695f}
#lt-demo .up-list input[type=file]{position:absolute;inset:0;opacity:0;cursor:pointer;margin:0;height:100%}
#lt-demo .up-list section strong{margin:10px 0;color:#15665b;font-size:16px}
#lt-demo .up-value{height:auto;padding:8px;overflow-wrap:anywhere}
#lt-demo .up-card .up-save{flex:none}
#lt-demo .up-card .up-save{font-size:15px;font-weight:650;line-height:1.3;min-height:45px;background:#11695f;color:white;border-radius:24px;width:100%}
#lt-demo .lt-step,#lt-demo .lt-note{text-wrap:balance}
@media(max-width:360px){#lt-demo .up-card{padding:15px 10px}#lt-demo .up-head img{width:46px!important;height:46px!important}#lt-demo .up-head{gap:8px;font-size:13px}}
#tsunEnterGate .ts-wave-actions{position:absolute;inset:auto 0 max(22px,env(safe-area-inset-bottom));z-index:4;text-align:center;pointer-events:none}
.ts-wave-actions .home-feedback{margin:0 auto;pointer-events:auto}
#tsunEnterGate #tsunIntroScene.ts-journey-wave{bottom:max(68px,calc(env(safe-area-inset-bottom) + 46px))}
@media(max-width:760px){
 #tsunEnterGate #tsunWaveToggle{left:7px;right:auto;bottom:max(22px,env(safe-area-inset-bottom));width:44px;height:44px;font-size:0;gap:0;justify-content:center;color:#66818b}
 #tsunEnterGate #tsunWaveToggle span{font-size:16px}
 #tsunEnterGate .ts-wave-actions{inset-inline:50px 72px}
 .ts-wave-actions .home-feedback button{white-space:nowrap;font-size:clamp(12px,3.5vw,14px);gap:4px;padding-inline:8px}
}
@media(max-width:360px){
 .ts-wave-actions .home-feedback button{padding-inline:5px;gap:3px}
 .ts-wave-actions .home-feedback svg{width:16px}
}
</style></head>""")
home.write_text(source)

if preview:
    shutil.copyfile("scripts/insights-preview.html", output / "insights-preview.html")
else:
    for target in ("index.html", "custom-pet-tags.html", "zh-hant/custom-pet-tags.html"):
        dest = output / target
        dest.write_text(replace_once(dest.read_text(), "</body>", '<script defer src="/assets/store-journey.js"></script></body>'))
    policy = output / 'privacy.html'
    body = policy.read_text()
    for heading, note in [
        ('5. Browser storage', 'We use a random tab identifier in session storage for shopping analytics. We measure the broad referral source, furthest step and whether a hashed order reference matches a payment. Visits restart after 30 minutes of inactivity on re-entry. Visit data is used for up to 90 days. We respect Global Privacy Control and Do Not Track for these measurements.'),
        ('5. 瀏覽器本機儲存', '我們在分頁暫存隨機識別碼，統計到訪來源類別、最遠購買步驟，並以雜湊訂單編號比對付款結果。相隔 30 分鐘未操作後再次進入會另計訪問。訪問紀錄用於最多 90 天的分析。如啟用「全球私隱控制」或「請勿追蹤」，將不記錄這些瀏覽行為。')
    ]:
        body = replace_once(body, heading+'</h2>', heading+'</h2><p>'+note+'</p>')
    policy.write_text(body)
