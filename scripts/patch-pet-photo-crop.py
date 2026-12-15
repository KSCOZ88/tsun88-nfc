"""Let customers confirm their own photo framing before it enters the NFC draft."""
from pathlib import Path

page = Path('index.html')
source = page.read_text(encoding='utf-8')


def replace_once(old, new):
    global source
    if source.count(old) != 1:
        raise SystemExit(f'Photo adjustment build anchor missing or ambiguous: {old[:100]}')
    source = source.replace(old, new, 1)


replace_once('</head>', '''<link rel="stylesheet" href="/assets/tsun-photo-crop.css?v=1">
<script src="/assets/tsun-photo-crop.js?v=1"></script>
<style id="tsun-photo-adjustment-controls">
#nfcAdjustPhoto:not([hidden]){display:inline-flex;align-items:center;justify-content:center}
#nfcAdjustPhoto{min-height:44px;margin-top:4px;padding:8px 16px;border:1px solid #aac8c5;border-radius:999px;background:#fff;color:#244e42;font:inherit;font-size:13px;font-weight:600;cursor:pointer}
#nfcAdjustPhoto:focus-visible{outline:3px solid #397b95;outline-offset:3px}
#nfcAdjustPhoto:disabled{opacity:.55;cursor:wait}
</style></head>''')
replace_once(
    '      <small id="nfcPhotoStatus" role="status" aria-live="polite"></small>',
    '''      <button type="button" id="nfcAdjustPhoto" hidden translate="no"><span class="nfc-pick-en">Adjust photo</span><span class="nfc-pick-zh">調整照片</span></button>
      <small id="nfcPhotoStatus" role="status" aria-live="polite"></small>''',
)

# Replace the complete file/decode/automatic crop pipeline, including its old
# async face detector. Uploads and clipboard photos share the same confirmation.
start = source.index("'use strict';\nasync function nfcDogPortrait(image) {")
end = source.index('function bindNfcReviewDialog(){', start)
if source[start:end].count('function queueNfcPhoto(') != 1:
    raise SystemExit('Unexpected NFC photo pipeline')
source = source[:start] + Path('scripts/nfc-photo-upload.js').read_text(encoding='utf-8') + '\n' + source[end:]
replace_once('function bindNfcDraftFlow(){', 'function bindNfcDraftFlow(){\n  bindNfcPhotoAdjustment();')
replace_once('function renderNfcDraftCard(){', 'function renderNfcDraftCard(){\n  syncNfcPhotoControls();')
replace_once('function go(id){', "function go(id){\n  if(id!=='petProfile')window.TsunPhotoCrop?.cancel();")
replace_once('  nfcPhotoSequence++;nfcPhotoTask=Promise.resolve();', '  nfcPhotoSequence++;window.TsunPhotoCrop?.cancel();nfcPhotoActiveSequence=0;nfcPhotoTask=Promise.resolve();')

# The greeting must show the same accepted crop as the draft and public profile.
# Keep automatic fitting for the built-in breed portraits only.
replace_once("function mount({root,avatar,petName='',dialog=null,photoUrl='',language=''}){", "function mount({root,avatar,petName='',dialog=null,photoUrl='',language='',preserveFraming=false}){")
replace_once('if(photo)window.TsunPetFocus?.refit(photo);', 'if(photo&&!preserveFraming)window.TsunPetFocus?.refit(photo);')
replace_once('window.TsunPetFocus?.attach(img,portrait);', 'if(!preserveFraming)window.TsunPetFocus?.attach(img,portrait);')
replace_once('petName:p.pet_name,photoUrl:portraitSrc,dialog', 'petName:p.pet_name,photoUrl:portraitSrc,dialog,preserveFraming:hasPhoto')

page.write_text(source, encoding='utf-8')
