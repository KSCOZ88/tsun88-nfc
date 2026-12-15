#!/usr/bin/env python3
"""Apply the supplied Poodle, Cocker and Sheltie artwork before layout fitting.

The WebP originals are kept byte-for-byte in refreshed-portraits. This patch
updates the source catalogue as well as the older late catalogue overrides,
so every renderer receives the same portrait. Run before the merchant labels
and portrait-layout patches. --verify checks an already assembled index.html.
"""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re


SCRIPT_DIR = Path(__file__).resolve().parent
ASSET_DIR = SCRIPT_DIR / "refreshed-portraits"
MARKER = "/* tsun88-refreshed-portraits-v1 */"
COCKER_ALIASES = {"黑色": "黑白", "金色": "巴夫白", "红色": "红白"}
COCKER_COLOURS = ["黑白", "巴夫白", "红白", "巴夫色", "黑白褐"]
POODLE_COLOURS = ["香槟色", "红棕", "黑色", "灰色", "白色"]

TRANSLATIONS = {
    "喜乐蒂牧羊犬": ["喜樂蒂牧羊犬", "Shetland Sheepdog"],
    "喜乐蒂": ["喜樂蒂", "Sheltie"],
    "喜樂蒂": ["喜樂蒂", "Sheltie"],
    "巴夫色": ["巴夫色", "Buff"],
    "巴夫白": ["巴夫白", "Buff & white"],
    "黑白褐": ["黑白褐", "Black, white & tan"],
    "黑白三色": ["黑白三色", "Tricolour"],
}


def replace_once(source, before, after):
    if source.count(before) != 1:
        raise ValueError(f"Refreshed portrait anchor missing or ambiguous: {before[:110]}")
    return source.replace(before, after, 1)


def replace_pattern(source, pattern, replacement, description):
    result, count = re.subn(pattern, replacement, source, flags=re.M)
    if count != 1:
        raise ValueError(f"Refreshed portrait anchor missing or ambiguous: {description} ({count})")
    return result


def json_script(source, script_id):
    pattern = re.compile(
        r'(<script\b[^>]*\bid="' + re.escape(script_id) + r'"[^>]*>)(.*?)(</script>)',
        re.S,
    )
    matches = list(pattern.finditer(source))
    if len(matches) != 1:
        raise ValueError(f"Refreshed portrait JSON script missing or ambiguous: {script_id}")
    return matches[0], json.loads(matches[0][2])


def write_json_script(source, script_id, value):
    match, _ = json_script(source, script_id)
    return source[:match.start(2)] + json.dumps(value, ensure_ascii=False, separators=(",", ":")) + source[match.end(2):]


def load_assets():
    manifest = json.loads((ASSET_DIR / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("version") != 1 or len(manifest.get("portraits", {})) != 11:
        raise ValueError("Unexpected refreshed portrait manifest")
    assets = {}
    for key, item in manifest["portraits"].items():
        content = (ASSET_DIR / item["file"]).read_bytes()
        if hashlib.sha256(content).hexdigest() != item["sha256"]:
            raise ValueError(f"Original portrait changed: {item['file']}")
        assets[key] = "data:image/webp;base64," + base64.b64encode(content).decode("ascii")
    return manifest, assets


def load_landmarks(manifest):
    path = SCRIPT_DIR / "refreshed-portrait-landmarks.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    expected = {item["breed"] + "|" + item["colour"] for item in manifest["portraits"].values()}
    expected.update("cocker|" + colour for colour in COCKER_ALIASES)
    for kind in ("eyes", "mouths"):
        if not isinstance(data.get(kind), dict) or not expected.issubset(data[kind]):
            raise ValueError(f"Refreshed {kind} landmarks are incomplete")
    for old, new in COCKER_ALIASES.items():
        for kind in ("eyes", "mouths"):
            if data[kind]["cocker|" + old] != data[kind]["cocker|" + new]:
                raise ValueError(f"Legacy Cocker {kind} landmarks differ for {old}")
    return data


def constant_match(source, name):
    matches = list(re.finditer(
        r"\bconst\s+" + re.escape(name) + r"\s*=\s*(['\"])(data:image/webp;base64,[A-Za-z0-9+/=]+)\1\s*;",
        source,
    ))
    if len(matches) != 1:
        raise ValueError(f"Portrait constant missing or ambiguous: {name}")
    return matches[0]


def constant_uri(source, name):
    return constant_match(source, name)[2]


def replace_constant_uri(source, name, uri):
    match = constant_match(source, name)
    # Some historic breeds share identical image bytes under different names.
    # Change only this named declaration so those other breeds remain intact.
    return source[:match.start(2)] + uri + source[match.end(2):]


def patch_catalogue(source, assets):
    header = MARKER + "\nconst REFRESHED_PORTRAITS=" + json.dumps(assets, separators=(",", ":")) + ";\n"
    header += """const REFRESHED_COCKER_COLOUR_ALIASES=Object.freeze({'黑色':'黑白','金色':'巴夫白','红色':'红白'});
function normalisePortraitColour(key,colour){
  return key==='cocker'&&Object.prototype.hasOwnProperty.call(REFRESHED_COCKER_COLOUR_ALIASES,colour)?REFRESHED_COCKER_COLOUR_ALIASES[colour]:colour;
}
"""
    source = replace_once(source, "const breedCatalog=[", header + "const breedCatalog=[")
    poodle = """{key:'poodle',name:'泰迪（贵宾）',size:'small',sizeLabel:'小型犬',aliases:['贵宾','泰迪','玩具贵宾','迷你贵宾'],colors:['香槟色','红棕','黑色','灰色','白色'],avatar:REFRESHED_PORTRAITS['poodle-champagne'],avatarByColor:{'红棕':NEW_POODLE_RED,'黑色':NEW_POODLE_BLACK,'灰色':REFRESHED_PORTRAITS['poodle-grey'],'白色':POODLE_WHITE,'香槟色':REFRESHED_PORTRAITS['poodle-champagne']}},"""
    source = replace_pattern(source, r"^\{key:'poodle',[^\n]+$", lambda _: poodle, "base Poodle catalogue")
    cocker = """{key:'cocker',name:'可卡犬',size:'medium',sizeLabel:'中型犬',aliases:['美国可卡犬','英国可卡犬','美卡','英卡'],colors:['黑白','巴夫白','红白','巴夫色','黑白褐'],avatar:REFRESHED_PORTRAITS['cocker-black-white'],avatarByColor:{'黑白':REFRESHED_PORTRAITS['cocker-black-white'],'巴夫白':REFRESHED_PORTRAITS['cocker-buff-white'],'红白':REFRESHED_PORTRAITS['cocker-red-white'],'巴夫色':REFRESHED_PORTRAITS['cocker-buff'],'黑白褐':REFRESHED_PORTRAITS['cocker-tricolour'],'黑色':REFRESHED_PORTRAITS['cocker-black-white'],'金色':REFRESHED_PORTRAITS['cocker-buff-white'],'红色':REFRESHED_PORTRAITS['cocker-red-white']}},"""
    sheltie = """{key:'sheltie',name:'喜乐蒂牧羊犬',size:'medium',sizeLabel:'中型犬',aliases:['喜乐蒂','喜樂蒂','Shetland Sheepdog','Sheltie'],colors:['貂色','黑白','黑白三色'],avatar:REFRESHED_PORTRAITS['sheltie-sable'],avatarByColor:{'貂色':REFRESHED_PORTRAITS['sheltie-sable'],'黑白':REFRESHED_PORTRAITS['sheltie-black-white'],'黑白三色':REFRESHED_PORTRAITS['sheltie-tricolour']}},"""
    source = replace_pattern(source, r"^\{key:'cocker',[^\n]+$", lambda _: sheltie + "\n" + cocker, "base Cocker catalogue")

    # The historic FIX11 labels describe the same white-blaze patterns as the
    # supplied replacements. Keep aliases for saved designs without duplicate
    # colour buttons, and do not change the customer's owner or NFC fields.
    source = replace_once(source, """  patchBreed('cocker', {
    colors: ['黑色','金色','红色'],
    avatar: COCKER_BLACK_FIX11,
    avatarByColor: {'黑色': COCKER_BLACK_FIX11, '金色': COCKER_GOLD_FIX11, '红色': COCKER_RED_FIX11}
  });""", """  patchBreed('cocker', {
    colors: ['黑白','巴夫白','红白','巴夫色','黑白褐'],
    avatar: COCKER_BLACK_FIX11,
    avatarByColor: {
      '黑白': COCKER_BLACK_FIX11, '巴夫白': COCKER_GOLD_FIX11, '红白': COCKER_RED_FIX11,
      '巴夫色': REFRESHED_PORTRAITS['cocker-buff'], '黑白褐': REFRESHED_PORTRAITS['cocker-tricolour'],
      '黑色': COCKER_BLACK_FIX11, '金色': COCKER_GOLD_FIX11, '红色': COCKER_RED_FIX11
    }
  });""")
    source = replace_once(source, """  if(state && state.selectedBreedKey === 'cocker' && !['黑色','金色','红色'].includes(state.selectedBreedColor)) {
    state.selectedBreedColor = '黑色';
  }""", """  if(state && state.selectedBreedKey === 'cocker') {
    state.selectedBreedColor = normalisePortraitColour('cocker',state.selectedBreedColor);
    if(!findBreed('cocker').colors.includes(state.selectedBreedColor))state.selectedBreedColor='黑白';
  }""")
    source = replace_once(source,
        "poodle.colors=['红棕','黑色','灰色','白色','香槟色'];",
        "poodle.colors=['香槟色','红棕','黑色','灰色','白色'];")

    source = replace_once(source,
        "state.selectedBreedColor=design.selectedBreedColor||'';",
        "state.selectedBreedColor=normalisePortraitColour(state.selectedBreedKey,design.selectedBreedColor||'');")
    source = replace_once(source,
        "function breedAvatar(breedOrKey,color){const b=typeof breedOrKey==='string'?breedByKey(breedOrKey):breedOrKey;if(!b)return'';",
        "function breedAvatar(breedOrKey,color){const b=typeof breedOrKey==='string'?breedByKey(breedOrKey):breedOrKey;if(!b)return'';color=normalisePortraitColour(b.key,color);")

    swatches = """Object.assign(coatSwatches,{
'巴夫色':'#f6d993','巴夫白':'linear-gradient(135deg,#f3daa0 0 50%,#fff 51%)',
'黑白褐':'conic-gradient(#383637 0 34%,#fff 35% 67%,#ab7044 68%)',
'黑白三色':'conic-gradient(#383637 0 34%,#efefef 35% 67%,#cfa273 68%)'
});
"""
    source = replace_once(source, "const PORTRAIT_SCALE_110_KEYS=", swatches + "const PORTRAIT_SCALE_110_KEYS=")
    return source


def apply(source, manifest, assets, landmarks):
    if MARKER in source:
        verify(source, manifest, assets, landmarks)
        return source
    for key, item in manifest["portraits"].items():
        for name in item["replaceConstants"]:
            source = replace_constant_uri(source, name, assets[key])
    source = patch_catalogue(source, assets)
    _, translations = json_script(source, "tsun-locale-data")
    for label, (traditional, english) in TRANSLATIONS.items():
        translations["zh"][label] = traditional
        translations["en"][label] = english
    source = write_json_script(source, "tsun-locale-data", translations)
    for kind, script_id in (("eyes", "tsun-gaze-landmarks"), ("mouths", "tsun-mouth-landmarks")):
        _, existing = json_script(source, script_id)
        existing.update(landmarks[kind])
        source = write_json_script(source, script_id, existing)
    verify(source, manifest, assets, landmarks)
    return source


def verify(source, manifest, assets, landmarks):
    if source.count(MARKER) != 1:
        raise ValueError("Refreshed portrait marker missing or duplicated")
    if len(re.findall(r"\{key:'sheltie',name:", source)) != 1:
        raise ValueError("Sheltie catalogue entry missing or duplicated")
    for breed, colours in (("poodle", POODLE_COLOURS), ("cocker", COCKER_COLOURS), ("sheltie", ["貂色", "黑白", "黑白三色"])):
        match = re.search(r"\{key:'" + breed + r"',[^\n]+?colors:(\[[^\]]+\])", source)
        if not match or json.loads(match[1].replace("'", '"')) != colours:
            raise ValueError(f"Refreshed selectable colours mismatch: {breed}")
    for key, item in manifest["portraits"].items():
        if assets[key] not in source:
            raise ValueError(f"Refreshed portrait missing from assembled page: {key}")
        for name in item["replaceConstants"]:
            if constant_uri(source, name) != assets[key]:
                raise ValueError(f"Old portrait still assigned to {name}")
    _, translations = json_script(source, "tsun-locale-data")
    for label, (traditional, english) in TRANSLATIONS.items():
        if translations["zh"].get(label) != traditional or translations["en"].get(label) != english:
            raise ValueError(f"Refreshed portrait translation missing: {label}")
    for kind, script_id in (("eyes", "tsun-gaze-landmarks"), ("mouths", "tsun-mouth-landmarks")):
        _, existing = json_script(source, script_id)
        if any(existing.get(key) != value for key, value in landmarks[kind].items()):
            raise ValueError(f"Refreshed {kind} landmarks were overwritten")
    for expected in (
        "poodle.colors=['香槟色','红棕','黑色','灰色','白色'];",
        "colors: ['黑白','巴夫白','红白','巴夫色','黑白褐'],",
        "state.selectedBreedColor=normalisePortraitColour(state.selectedBreedKey,design.selectedBreedColor||'');",
    ):
        if expected not in source:
            raise ValueError(f"Refreshed portrait catalogue mismatch: {expected}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify", action="store_true", help="Check without modifying the assembled page")
    parser.add_argument("--page", type=Path, default=Path("index.html"))
    args = parser.parse_args()
    manifest, assets = load_assets()
    landmarks = load_landmarks(manifest)
    source = args.page.read_text(encoding="utf-8")
    if args.verify:
        verify(source, manifest, assets, landmarks)
    else:
        updated = apply(source, manifest, assets, landmarks)
        if updated != source:
            args.page.write_text(updated, encoding="utf-8")
    print("Refreshed portraits verified: 11 original images, 5 Cocker colours, 3 Sheltie colours; legacy selections retained.")


if __name__ == "__main__":
    main()
