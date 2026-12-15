#!/usr/bin/env python3
"""Install the third supplied portrait batch before rendering/layout patches.

Run after both earlier portrait patches. Originals are copied byte-for-byte;
only explicitly named image constants are replaced, including late overrides.
Old colour names remain aliases and the unsupplied light-brown TuSong remains
selectable. --verify checks the assembled page before media externalisation.
"""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re


SCRIPT_DIR = Path(__file__).resolve().parent
ASSET_DIR = SCRIPT_DIR / "portrait-batch-three"
MARKER = "/* tsun88-portrait-batch-three-v1 */"
PREVIOUS_MARKERS = ("/* tsun88-refreshed-portraits-v1 */", "/* tsun88-portrait-batch-two-v1 */")
OLD_COLOURS = {
    "italian-greyhound": ["灰白", "黑色", "纯白色"],
    "mini-schnauzer": ["椒盐", "黑银", "纯黑"],
    "samoyed": ["纯白色"],
    "tu-song": ["雪白", "奶油黄", "土棕", "纯黑", "浅棕", "白奶油"],
    "westie": ["纯白色"],
    "shih-tzu": ["黑白", "金白"],
}
TRANSLATIONS = {"深灰色": ["深灰色", "Dark grey"], "灰蓝": ["灰藍", "Blue grey"]}
SWATCHES = {"深灰色": "#383637", "灰蓝": "#96a9b3"}
NORMALISE_LINES = """  const batchThreeAliases=PORTRAIT_BATCH_THREE_ALIASES[key];
  if(batchThreeAliases&&Object.prototype.hasOwnProperty.call(batchThreeAliases,colour))colour=batchThreeAliases[colour];
"""


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def replace_once(source, before, after):
    count = source.count(before)
    if count != 1:
        raise ValueError(f"Portrait batch three anchor missing or ambiguous ({count}): {before[:110]}")
    return source.replace(before, after, 1)


def constant_match(source, name):
    matches = list(re.finditer(
        r"\bconst\s+" + re.escape(name) + r"\s*=\s*(['\"])(data:image/webp;base64,[A-Za-z0-9+/=]+)\1\s*;", source,
    ))
    if len(matches) != 1:
        raise ValueError(f"Portrait batch three constant missing or ambiguous: {name}")
    return matches[0]


def constant_uri(source, name):
    return constant_match(source, name)[2]


def replace_constant_uri(source, name, uri):
    match = constant_match(source, name)
    # Historic Cocker, ShihTzu and Schnauzer constants share identical bytes.
    # Replacing only the named URI span prevents cross-breed asset changes.
    return source[:match.start(2)] + uri + source[match.end(2):]


def named_image_constants(source):
    result = {}
    for match in re.finditer(
        r"\bconst\s+(\w+)\s*=\s*(['\"])(data:image/[A-Za-z0-9.+-]+;base64,[A-Za-z0-9+/=]+)\2\s*;", source,
    ):
        result.setdefault(match[1], []).append(match[3])
    return result


def json_script(source, script_id):
    matches = list(re.finditer(
        r'(<script\b[^>]*\bid="' + re.escape(script_id) + r'"[^>]*>)(.*?)(</script>)', source, re.S,
    ))
    if len(matches) != 1:
        raise ValueError(f"Portrait batch three JSON script missing or ambiguous: {script_id}")
    return matches[0], json.loads(matches[0][2])


def write_json_script(source, script_id, value):
    match, _ = json_script(source, script_id)
    return source[:match.start(2)] + compact(value) + source[match.end(2):]


def catalogue_match(source, breed):
    matches = list(re.finditer(r"^\{key:'" + re.escape(breed) + r"',[^\n]+$", source, re.M))
    if len(matches) != 1:
        raise ValueError(f"Portrait batch three catalogue missing or ambiguous: {breed}")
    return matches[0]


def catalogue_colours(line):
    match = re.search(r"colors:(\[[^\]]+\])", line)
    if not match:
        raise ValueError("Portrait batch three colour anchor missing")
    return json.loads(match[1].replace("'", '"'))


def load_assets():
    manifest = json.loads((ASSET_DIR / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("version") != 1 or manifest.get("batch") != 3 or len(manifest.get("portraits", {})) != 17:
        raise ValueError("Unexpected portrait batch three manifest")
    if set(manifest.get("selectableColours", {})) != set(OLD_COLOURS):
        raise ValueError("Portrait batch three breed set changed")
    assets, constants = {}, set()
    for key, item in manifest["portraits"].items():
        filename = item["file"]
        if Path(filename).name != filename or not filename.isascii() or not filename.endswith(".webp"):
            raise ValueError(f"Invalid portrait batch three filename: {filename}")
        content = (ASSET_DIR / filename).read_bytes()
        if hashlib.sha256(content).hexdigest() != item["sha256"]:
            raise ValueError(f"Original batch three portrait changed: {filename}")
        if item["colour"] not in manifest["selectableColours"].get(item["breed"], []):
            raise ValueError(f"Batch three colour is not selectable: {key}")
        for name in item["replaceConstants"]:
            if name in constants:
                raise ValueError(f"Portrait constant assigned to multiple replacements: {name}")
            constants.add(name)
        assets[key] = "data:image/webp;base64," + base64.b64encode(content).decode("ascii")
    return manifest, assets


def load_landmarks(manifest):
    data = json.loads((SCRIPT_DIR / "portrait-batch-three-landmarks.json").read_text(encoding="utf-8"))
    expected = {item["breed"] + "|" + item["colour"] for item in manifest["portraits"].values()}
    aliases = manifest["legacyColourAliases"]
    expected.update(breed + "|" + old for breed, mapping in aliases.items() for old in mapping)
    for kind in ("eyes", "mouths"):
        if not isinstance(data.get(kind), dict) or set(data[kind]) != expected:
            raise ValueError(f"Batch three {kind} landmarks must contain the 17 portraits and 4 aliases")
        for breed, mapping in aliases.items():
            for old, new in mapping.items():
                if data[kind][breed + "|" + old] != data[kind][breed + "|" + new]:
                    raise ValueError(f"Legacy {breed} {kind} landmarks differ for {old}")
    return data


def asset_references(manifest, breed):
    references = {
        item["colour"]: "PORTRAIT_BATCH_THREE_ASSETS[" + compact(key) + "]"
        for key, item in manifest["portraits"].items() if item["breed"] == breed
    }
    references.update(manifest["preservedColours"].get(breed, {}))
    for old, new in manifest["legacyColourAliases"].get(breed, {}).items():
        references[old] = references[new]
    return references


def patch_catalogue(source, manifest, assets):
    header = MARKER + "\nconst PORTRAIT_BATCH_THREE_ASSETS=" + compact(assets) + ";\n"
    header += "const PORTRAIT_BATCH_THREE_ALIASES=Object.freeze(" + compact(manifest["legacyColourAliases"]) + ");\n"
    source = replace_once(source, "const PORTRAIT_BATCH_TWO_ALIASES=", header + "const PORTRAIT_BATCH_TWO_ALIASES=")
    # Add the new aliases before the previous helper's unchanged logic. This
    # keeps both earlier batches' verification and saved-design compatibility.
    source = replace_once(source, "function normalisePortraitColour(key,colour){\n",
        "function normalisePortraitColour(key,colour){\n" + NORMALISE_LINES)
    for breed, colours in manifest["selectableColours"].items():
        match = catalogue_match(source, breed)
        line = match[0]
        if catalogue_colours(line) != OLD_COLOURS[breed] or line.count(",colors:") != 1:
            raise ValueError(f"Batch three source catalogue changed: {breed}")
        prefix = line.split(",colors:", 1)[0]
        references = asset_references(manifest, breed)
        colour_map = "{" + ",".join(compact(colour) + ":" + ref for colour, ref in references.items()) + "}"
        entry = prefix + ",colors:" + compact(colours) + ",avatar:" + references[colours[0]] + ",avatarByColor:" + colour_map + "},"
        source = source[:match.start()] + entry + source[match.end():]
    source = replace_once(source, """  patchBreed('shih-tzu',{
    avatar: SHIHTZU_BLACKWHITE,
    avatarByColor: {'黑白': SHIHTZU_BLACKWHITE, '金白': SHIHTZU_GOLDWHITE}
  });""", """  patchBreed('shih-tzu',{
    avatar: SHIHTZU_BLACKWHITE,
    avatarByColor: {'灰白': SHIHTZU_BLACKWHITE, '黄白': SHIHTZU_GOLDWHITE,
      '黑白': SHIHTZU_BLACKWHITE, '金白': SHIHTZU_GOLDWHITE}
  });""")
    for before, after in (
        ("if(key==='shih-tzu' && color==='黑白')", "if(key==='shih-tzu' && normalisePortraitColour(key,color)==='灰白')"),
        ("if(key==='shih-tzu' && color==='金白')", "if(key==='shih-tzu' && normalisePortraitColour(key,color)==='黄白')"),
        ("if(activeBreedColor==='土棕')", "if(normalisePortraitColour('tu-song',activeBreedColor)==='红棕')"),
    ):
        source = replace_once(source, before, after)
    source = replace_once(source, "const PORTRAIT_SCALE_110_KEYS=",
        "Object.assign(coatSwatches," + compact(SWATCHES) + ");\nconst PORTRAIT_SCALE_110_KEYS=")
    return source


def apply(source, manifest, assets, landmarks):
    if any(source.count(marker) != 1 for marker in PREVIOUS_MARKERS):
        raise ValueError("Run both earlier portrait patches before portrait batch three")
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
    if any(source.count(marker) != 1 for marker in (*PREVIOUS_MARKERS, MARKER)):
        raise ValueError("A portrait batch marker is missing or duplicated")
    for key, item in manifest["portraits"].items():
        if assets[key] not in source:
            raise ValueError(f"Batch three portrait missing: {key}")
        for name in item["replaceConstants"]:
            if constant_uri(source, name) != assets[key]:
                raise ValueError(f"Old batch three portrait still assigned to {name}")
    for breed, colours in manifest["selectableColours"].items():
        line = catalogue_match(source, breed)[0]
        if catalogue_colours(line) != colours:
            raise ValueError(f"Batch three selectable colours mismatch: {breed}")
        for colour, ref in asset_references(manifest, breed).items():
            if compact(colour) + ":" + ref not in line:
                raise ValueError(f"Batch three catalogue avatar missing: {breed}|{colour}")
    _, translations = json_script(source, "tsun-locale-data")
    for label, (traditional, english) in TRANSLATIONS.items():
        if translations["zh"].get(label) != traditional or translations["en"].get(label) != english:
            raise ValueError(f"Batch three translation missing: {label}")
    for colours in manifest["selectableColours"].values():
        for colour in colours:
            if colour not in translations["zh"] or colour not in translations["en"]:
                raise ValueError(f"Batch three selectable colour translation missing: {colour}")
    for kind, script_id in (("eyes", "tsun-gaze-landmarks"), ("mouths", "tsun-mouth-landmarks")):
        _, existing = json_script(source, script_id)
        if any(existing.get(key) != value for key, value in landmarks[kind].items()):
            raise ValueError(f"Batch three {kind} landmarks were overwritten")
    for expected in (
        "const PORTRAIT_BATCH_THREE_ALIASES=Object.freeze(" + compact(manifest["legacyColourAliases"]) + ");",
        NORMALISE_LINES,
        "const aliases=key==='cocker'?REFRESHED_COCKER_COLOUR_ALIASES:PORTRAIT_BATCH_TWO_ALIASES[key];",
        "avatarByColor: {'灰白': SHIHTZU_BLACKWHITE, '黄白': SHIHTZU_GOLDWHITE,",
        "schnauzer.avatarByColor = {'椒盐': pepper, '黑银': SCHNAUZER_BLACKSILVER_FIX11, '纯黑': SCHNAUZER_BLACK_FIX11};",
        "if(key==='shih-tzu' && normalisePortraitColour(key,color)==='灰白')",
        "if(key==='shih-tzu' && normalisePortraitColour(key,color)==='黄白')",
        "if(normalisePortraitColour('tu-song',activeBreedColor)==='红棕')",
        "state.selectedBreedColor=normalisePortraitColour(state.selectedBreedKey,design.selectedBreedColor||'');",
        "Object.assign(coatSwatches," + compact(SWATCHES) + ");",
    ):
        if expected not in source:
            raise ValueError(f"Batch three compatibility anchor missing: {expected[:110]}")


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
    print("Portrait batch three verified: 17 original images, 6 breeds, 2 new colours; four aliases and light-brown TuSong retained.")


if __name__ == "__main__":
    main()
