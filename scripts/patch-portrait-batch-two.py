#!/usr/bin/env python3
"""Install the second supplied portrait batch before any rendering patches.

Run after patch-refreshed-portraits.py and before merchant labels and measured
portrait layouts. Uploaded WebP files remain byte-for-byte originals. Historic
named declarations and later catalogue overrides are updated together; saved
colour labels remain aliases, and the unsupplied Cavalier tricolour is retained.
Use --page for a build fixture or --verify for an assembled, unexternalised page.
"""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re


SCRIPT_DIR = Path(__file__).resolve().parent
ASSET_DIR = SCRIPT_DIR / "portrait-batch-two"
MARKER = "/* tsun88-portrait-batch-two-v1 */"
FIRST_BATCH_MARKER = "/* tsun88-refreshed-portraits-v1 */"
PRESERVED_CAVALIER = "PORTRAIT_BATCH_TWO_PRESERVED_CAVALIER_TRICOLOUR"
OLD_COLOURS = {
    "akita": ["赤（红）", "黑白", "白"],
    "pug": ["浅黄褐色", "黑色"],
    "bichon-frise": ["纯白色"],
    "pomeranian": ["橘黄", "白色"],
    "cavalier": ["红白", "黑棕白"],
    "chihuahua": ["黄", "黑白", "铁包金"],
    "jack-russell": ["白棕"],
}
TRANSLATIONS = {
    "赤色": ["赤色", "Red"],
    "布伦海姆色": ["布倫海姆色", "Blenheim"],
    "红宝石色": ["紅寶石色", "Ruby"],
    "鹿色": ["鹿色", "Fawn"],
    "黑褐色": ["黑褐色", "Black & tan"],
    "巧克力褐色": ["巧克力褐色", "Chocolate & tan"],
}
SWATCHES = {
    "赤色": "#b36b3e",
    "黄色": "#f3d991",
    "布伦海姆色": "linear-gradient(135deg,#aa6f43 0 50%,#fff 51%)",
    "红宝石色": "#a8693e",
    "鹿色": "linear-gradient(135deg,#d6b874 0 60%,#fff 61%)",
    "黑褐色": "linear-gradient(135deg,#111 0 60%,#f4da91 61%)",
    "巧克力褐色": "linear-gradient(135deg,#453125 0 60%,#c6995c 61%)",
}


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def replace_once(source, before, after):
    count = source.count(before)
    if count != 1:
        raise ValueError(f"Portrait batch two anchor missing or ambiguous ({count}): {before[:110]}")
    return source.replace(before, after, 1)


def constant_match(source, name):
    matches = list(re.finditer(
        r"\bconst\s+" + re.escape(name) + r"\s*=\s*(['\"])(data:image/webp;base64,[A-Za-z0-9+/=]+)\1\s*;",
        source,
    ))
    if len(matches) != 1:
        raise ValueError(f"Portrait batch two constant missing or ambiguous: {name}")
    return matches[0]


def constant_uri(source, name):
    return constant_match(source, name)[2]


def replace_constant_uri(source, name, uri):
    match = constant_match(source, name)
    # Different historic breeds share identical WebP bytes. Never replace the
    # payload globally: only change the span belonging to this named constant.
    return source[:match.start(2)] + uri + source[match.end(2):]


def named_image_constants(source):
    result = {}
    for match in re.finditer(
        r"\bconst\s+(\w+)\s*=\s*(['\"])(data:image/[A-Za-z0-9.+-]+;base64,[A-Za-z0-9+/=]+)\2\s*;",
        source,
    ):
        result.setdefault(match[1], []).append(match[3])
    return result


def json_script(source, script_id):
    matches = list(re.finditer(
        r'(<script\b[^>]*\bid="' + re.escape(script_id) + r'"[^>]*>)(.*?)(</script>)',
        source, re.S,
    ))
    if len(matches) != 1:
        raise ValueError(f"Portrait batch two JSON script missing or ambiguous: {script_id}")
    return matches[0], json.loads(matches[0][2])


def write_json_script(source, script_id, value):
    match, _ = json_script(source, script_id)
    return source[:match.start(2)] + compact(value) + source[match.end(2):]


def catalogue_match(source, breed):
    matches = list(re.finditer(r"^\{key:'" + re.escape(breed) + r"',[^\n]+$", source, re.M))
    if len(matches) != 1:
        raise ValueError(f"Portrait batch two catalogue missing or ambiguous: {breed}")
    return matches[0]


def catalogue_colours(line):
    match = re.search(r"colors:(\[[^\]]+\])", line)
    if not match:
        raise ValueError("Portrait batch two catalogue colour anchor missing")
    return json.loads(match[1].replace("'", '"'))


def load_assets():
    manifest = json.loads((ASSET_DIR / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("version") != 1 or manifest.get("batch") != 2 or len(manifest.get("portraits", {})) != 20:
        raise ValueError("Unexpected portrait batch two manifest")
    if set(manifest.get("selectableColours", {})) != set(OLD_COLOURS):
        raise ValueError("Portrait batch two breed set changed")
    assets, constants = {}, set()
    for key, item in manifest["portraits"].items():
        filename = item["file"]
        if Path(filename).name != filename or not filename.isascii() or not filename.endswith(".webp"):
            raise ValueError(f"Invalid portrait batch two filename: {filename}")
        content = (ASSET_DIR / filename).read_bytes()
        if hashlib.sha256(content).hexdigest() != item["sha256"]:
            raise ValueError(f"Original batch two portrait changed: {filename}")
        if item["colour"] not in manifest["selectableColours"].get(item["breed"], []):
            raise ValueError(f"Portrait batch two colour is not selectable: {key}")
        for name in item["replaceConstants"]:
            if name in constants:
                raise ValueError(f"Portrait constant assigned to multiple replacements: {name}")
            constants.add(name)
        assets[key] = "data:image/webp;base64," + base64.b64encode(content).decode("ascii")
    return manifest, assets


def load_landmarks(manifest):
    path = SCRIPT_DIR / "portrait-batch-two-landmarks.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    expected = {item["breed"] + "|" + item["colour"] for item in manifest["portraits"].values()}
    aliases = manifest["legacyColourAliases"]
    expected.update(breed + "|" + old for breed, mapping in aliases.items() for old in mapping)
    for kind in ("eyes", "mouths"):
        if not isinstance(data.get(kind), dict) or set(data[kind]) != expected:
            raise ValueError(f"Portrait batch two {kind} landmarks must contain the 20 portraits and 7 aliases")
        for breed, mapping in aliases.items():
            for old, new in mapping.items():
                if data[kind][breed + "|" + old] != data[kind][breed + "|" + new]:
                    raise ValueError(f"Legacy {breed} {kind} landmarks differ for {old}")
    return data


def asset_references(manifest, breed):
    references = {
        item["colour"]: "PORTRAIT_BATCH_TWO_ASSETS[" + compact(key) + "]"
        for key, item in manifest["portraits"].items() if item["breed"] == breed
    }
    if breed == "cavalier":
        references["黑棕白"] = PRESERVED_CAVALIER
    for old, new in manifest["legacyColourAliases"].get(breed, {}).items():
        references[old] = references[new]
    return references


def patch_catalogue(source, manifest, assets):
    # The unsupplied tricolour currently lives inside a later IIFE. Keep the
    # exact original bytes available to the initial catalogue as well, avoiding
    # a temporary Blenheim thumbnail for that pre-existing option at startup.
    preserved = constant_uri(source, "CAVALIER_BLACKTANWHITE_AVATAR")
    header = MARKER + "\nconst PORTRAIT_BATCH_TWO_ASSETS=" + compact(assets) + ";\n"
    header += "const PORTRAIT_BATCH_TWO_ALIASES=Object.freeze(" + compact(manifest["legacyColourAliases"]) + ");\n"
    header += "const " + PRESERVED_CAVALIER + "=" + compact(preserved) + ";\n"
    source = replace_once(source, "const REFRESHED_COCKER_COLOUR_ALIASES=", header + "const REFRESHED_COCKER_COLOUR_ALIASES=")
    source = replace_once(source, """function normalisePortraitColour(key,colour){
  return key==='cocker'&&Object.prototype.hasOwnProperty.call(REFRESHED_COCKER_COLOUR_ALIASES,colour)?REFRESHED_COCKER_COLOUR_ALIASES[colour]:colour;
}""", """function normalisePortraitColour(key,colour){
  const aliases=key==='cocker'?REFRESHED_COCKER_COLOUR_ALIASES:PORTRAIT_BATCH_TWO_ALIASES[key];
  return aliases&&Object.prototype.hasOwnProperty.call(aliases,colour)?aliases[colour]:colour;
}""")
    for breed, colours in manifest["selectableColours"].items():
        match = catalogue_match(source, breed)
        line = match[0]
        if catalogue_colours(line) != OLD_COLOURS[breed] or line.count(",colors:") != 1:
            raise ValueError(f"Portrait batch two source catalogue changed: {breed}")
        prefix = line.split(",colors:", 1)[0]
        references = asset_references(manifest, breed)
        colour_map = "{" + ",".join(compact(colour) + ":" + ref for colour, ref in references.items()) + "}"
        entry = prefix + ",colors:" + compact(colours) + ",avatar:" + references[colours[0]] + ",avatarByColor:" + colour_map + "},"
        source = source[:match.start()] + entry + source[match.end():]

    source = replace_once(source, """  patchBreed('pomeranian',{
    avatar: POM_ORANGE_PATCH,
    avatarByColor: {'橘黄': POM_ORANGE_PATCH, '白色': POM_WHITE_PATCH}
  });""", """  patchBreed('pomeranian',{
    avatar: POM_ORANGE_PATCH,
    avatarByColor: {'黄色': POM_ORANGE_PATCH, '白色': POM_WHITE_PATCH, '橘黄': POM_ORANGE_PATCH}
  });""")
    source = replace_once(source, """  patchBreed('pomeranian', {
    avatar: POM_ORANGE_FIX11,
    avatarByColor: {'橘黄': POM_ORANGE_FIX11, '白色': POM_WHITE_FIX11}
  });""", """  patchBreed('pomeranian', {
    avatar: POM_ORANGE_FIX11,
    avatarByColor: {'黄色': POM_ORANGE_FIX11, '白色': POM_WHITE_FIX11, '橘黄': POM_ORANGE_FIX11}
  });""")
    source = replace_once(source, """  const akita=byKey('akita');
  if(akita){
    akita.avatarByColor=Object.assign({},akita.avatarByColor||{},
      {'黑白':ALT_AKITA_3,'白':ALT_AKITA_2});
  }""", """  const akita=byKey('akita');
  if(akita){
    akita.avatarByColor=Object.assign({},akita.avatarByColor||{},
      {'赤色':ALT_AKITA_1,'灰色':ALT_AKITA_3,'白色':ALT_AKITA_2,
       '赤（红）':ALT_AKITA_1,'黑白':ALT_AKITA_3,'白':ALT_AKITA_2});
  }""")
    source = replace_once(source,
        "if(activeBreedKey==='chihuahua'&&activeBreedColor==='黄')",
        "if(activeBreedKey==='chihuahua'&&normalisePortraitColour('chihuahua',activeBreedColor)==='鹿色')")
    source = replace_once(source, "const PORTRAIT_SCALE_110_KEYS=",
        "Object.assign(coatSwatches," + compact(SWATCHES) + ");\nconst PORTRAIT_SCALE_110_KEYS=")
    return source


def apply(source, manifest, assets, landmarks):
    if source.count(FIRST_BATCH_MARKER) != 1:
        raise ValueError("Run patch-refreshed-portraits.py before portrait batch two")
    if MARKER in source:
        verify(source, manifest, assets, landmarks)
        return source
    original_constants = named_image_constants(source)
    replaced = set()
    for key, item in manifest["portraits"].items():
        for name in item["replaceConstants"]:
            source = replace_constant_uri(source, name, assets[key])
            replaced.add(name)
    source = patch_catalogue(source, manifest, assets)
    _, translations = json_script(source, "tsun-locale-data")
    for label, (traditional, english) in TRANSLATIONS.items():
        translations["zh"][label] = traditional
        translations["en"][label] = english
    source = write_json_script(source, "tsun-locale-data", translations)
    for kind, script_id in (("eyes", "tsun-gaze-landmarks"), ("mouths", "tsun-mouth-landmarks")):
        _, existing = json_script(source, script_id)
        existing.update(landmarks[kind])
        source = write_json_script(source, script_id, existing)
    current_constants = named_image_constants(source)
    for name, values in original_constants.items():
        if name not in replaced and current_constants.get(name) != values:
            raise ValueError(f"Unrelated portrait constant was changed: {name}")
    verify(source, manifest, assets, landmarks)
    return source


def verify(source, manifest, assets, landmarks):
    if source.count(MARKER) != 1 or source.count(FIRST_BATCH_MARKER) != 1:
        raise ValueError("Portrait batch two or first-batch marker missing or duplicated")
    for key, item in manifest["portraits"].items():
        if assets[key] not in source:
            raise ValueError(f"Batch two portrait missing: {key}")
        for name in item["replaceConstants"]:
            if constant_uri(source, name) != assets[key]:
                raise ValueError(f"Old batch two portrait still assigned to {name}")
    for breed, colours in manifest["selectableColours"].items():
        line = catalogue_match(source, breed)[0]
        if catalogue_colours(line) != colours:
            raise ValueError(f"Batch two selectable colours mismatch: {breed}")
        for colour, ref in asset_references(manifest, breed).items():
            if compact(colour) + ":" + ref not in line:
                raise ValueError(f"Batch two catalogue avatar missing: {breed}|{colour}")
    if constant_uri(source, PRESERVED_CAVALIER) != constant_uri(source, "CAVALIER_BLACKTANWHITE_AVATAR"):
        raise ValueError("Existing Cavalier tricolour was not preserved")
    _, translations = json_script(source, "tsun-locale-data")
    for label, (traditional, english) in TRANSLATIONS.items():
        if translations["zh"].get(label) != traditional or translations["en"].get(label) != english:
            raise ValueError(f"Batch two translation missing: {label}")
    for colours in manifest["selectableColours"].values():
        for colour in colours:
            if colour not in translations["zh"] or colour not in translations["en"]:
                raise ValueError(f"Batch two selectable colour translation missing: {colour}")
    for kind, script_id in (("eyes", "tsun-gaze-landmarks"), ("mouths", "tsun-mouth-landmarks")):
        _, existing = json_script(source, script_id)
        if any(existing.get(key) != value for key, value in landmarks[kind].items()):
            raise ValueError(f"Batch two {kind} landmarks were overwritten")
    for expected in (
        "const PORTRAIT_BATCH_TWO_ALIASES=Object.freeze(" + compact(manifest["legacyColourAliases"]) + ");",
        "const aliases=key==='cocker'?REFRESHED_COCKER_COLOUR_ALIASES:PORTRAIT_BATCH_TWO_ALIASES[key];",
        "avatarByColor: {'黄色': POM_ORANGE_PATCH, '白色': POM_WHITE_PATCH, '橘黄': POM_ORANGE_PATCH}",
        "avatarByColor: {'黄色': POM_ORANGE_FIX11, '白色': POM_WHITE_FIX11, '橘黄': POM_ORANGE_FIX11}",
        "{'赤色':ALT_AKITA_1,'灰色':ALT_AKITA_3,'白色':ALT_AKITA_2,",
        "{'黑棕白':CAVALIER_BLACKTANWHITE_AVATAR}",
        "state.selectedBreedColor=normalisePortraitColour(state.selectedBreedKey,design.selectedBreedColor||'');",
        "if(activeBreedKey==='chihuahua'&&normalisePortraitColour('chihuahua',activeBreedColor)==='鹿色')",
        "Object.assign(coatSwatches," + compact(SWATCHES) + ");",
    ):
        if expected not in source:
            raise ValueError(f"Batch two catalogue or compatibility anchor missing: {expected[:110]}")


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
    print("Portrait batch two verified: 20 original images, 7 breeds, 7 new colours; legacy selections and Cavalier tricolour retained.")


if __name__ == "__main__":
    main()
