"""Keep Android previews interactive and tighten the mobile design controls."""
from pathlib import Path
import re

page = Path("index.html")
source = page.read_text()


def replace(old, new):
    global source
    assert source.count(old) == 1, old
    source = source.replace(old, new)


# Android browsers with their own native player can composite video above HTML
# and modal controls. Keep the same landscape without mounting a player.
replace(
    "  const activity=window.TsunMobileActivity;\n  const scenes=",
    "  const activity=window.TsunMobileActivity;\n"
    "  const useStillLandscapes=/Android/i.test(navigator.userAgent)||navigator.userAgentData?.platform==='Android';\n"
    "  const scenes=",
)
replace(
    """  const scenes=[...document.querySelectorAll('[data-nature-scene]')].map(scene=>{
    const video=scene.querySelector('video');
    const poster=source(scene.dataset.natureScene,'poster');
    scene.style.backgroundImage='url("'+poster+'")';
    video.poster=poster;""",
    """  const scenes=[...document.querySelectorAll('[data-nature-scene]')].flatMap(scene=>{
    const video=scene.querySelector('video');
    const poster=source(scene.dataset.natureScene,'poster');
    scene.style.backgroundImage='url("'+poster+'")';
    if(useStillLandscapes){
      video.remove();
      scene.dataset.still='true';
      if(scene.dataset.natureScene==='builder')scene.closest('.stage')?.classList.add('cinematic-preview');
      return [];
    }
    video.poster=poster;""",
)
replace(
    "return {scene,video,kind:scene.dataset.natureScene,visible:true,pending:false,failed:false,blocked:false,attempt:0};",
    "return [{scene,video,kind:scene.dataset.natureScene,visible:true,pending:false,failed:false,blocked:false,attempt:0}];",
)

# Catalogue portraits become asset URLs in the published storefront. Resolve
# them through the same selector as the editor and validate uploads separately.
start = source.index("  const portraitStyle=profileOrder.nfcProfile?.photoData?")
end = source.index("  const content=document.getElementById('orderDocumentContent');", start)
replace(source[start:end], r'''  const uploadedPhoto=profileOrder.nfcProfile?.photoData||'';
  const hasPhoto=/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(uploadedPhoto);
  const portraitSrc=hasPhoto?uploadedPhoto:selectedNfcPortrait(profileOrder);
  const portraitStyle=hasPhoto?'':' class="nfc-contained-avatar"';
  const photo=portraitSrc?'<img src="'+e(portraitSrc)+'" alt="宠物照片"'+portraitStyle+'>':'<span aria-label="宠物头像">🐶</span>';
''')
replace("if(!profileOrder.nfcProfile?.photoData)fitNfcCircularPortrait(", "if(!hasPhoto)fitNfcCircularPortrait(")
replace("petName:p.pet_name,photoUrl:p.photo_data,dialog", "petName:p.pet_name,photoUrl:portraitSrc,dialog")

# Use the existing file input and status in the portrait area, with the draft
# image as the sole photo preview.
match = re.search(r'^ *<div class="field wide"><div class="nfc-photo-heading">[^\n]*\n', source, re.M)
assert match
replace(match.group(), "")
replace(
    '</div></div><h3 id="nfcDraftName"',
    '''</div><div class="nfc-portrait-upload">
      <label class="nfc-portrait-choose" for="nfcPhotoInput">
        <span translate="no"><span class="nfc-pick-en">Choose from photos</span><span class="nfc-pick-zh">從相簿選擇</span></span>
        <input id="nfcPhotoInput" type="file" accept="image/*">
      </label>
      <button type="button" id="nfcPastePhoto" hidden translate="no"><span class="nfc-pick-en">Paste photo</span><span class="nfc-pick-zh">貼上照片</span></button>
      <small id="nfcPhotoStatus" role="status" aria-live="polite"></small>
    </div></div><h3 id="nfcDraftName"''',
)
start = source.index("  const nfcPhotoInput=document.getElementById('nfcPhotoInput'),")
end = source.index("  if(nfcPhotoInput&&!nfcPhotoInput.dataset.bound)", start)
source = source[:start] + "  const nfcPhotoInput=document.getElementById('nfcPhotoInput');\n" + source[end:]
start = source.index("  const image=document.getElementById('nfcPhotoPreview'),fallback=")
end = source.index("  if(!state.nfcProfile.photoData)", start)
source = source[:start] + source[end:]
replace("  for(const id of ['nfcPhotoPreview','fpsProofPreview']){", "  for(const id of ['fpsProofPreview']){")
replace("if(id==='nfcPhotoPreview')preview.style.display='none';", "")
replace("  const photoDefault=document.getElementById('nfcPhotoDefault');if(photoDefault)photoDefault.style.display='';\n", "")
replace("['nfcDraftSelectedAvatar','nfcUploadSelectedAvatar']", "['nfcDraftSelectedAvatar']")
replace("    const image=document.getElementById('nfcPhotoPreview');image.src=data;image.style.display='block';document.getElementById('nfcPhotoDefault').style.display='none';\n", "")
# Bake the same portrait into the profile payload for the shop and merchant builder.
replace("function queueNfcPhoto(file){", Path("scripts/nfc-dog-portrait.js").read_text() + "\nfunction queueNfcPhoto(file){")
start = source.index("      try{const scale=Math.min(1,700/", source.index("function queueNfcPhoto(file)"))
end = source.index("\n", start)
source = source[:start] + "      nfcDogPortrait(image).then(resolve,reject);" + source[end:]
replace("  {id:'nfcPhotoInput',image:'nfcPhotoPreview',en:['Choose photo','No photo selected','Photo added'],zh:['選擇照片','尚未選擇照片','已加入照片']},\n", "")

replace("  const sequence=++nfcPhotoSequence;if(!file)return;", "  if(!file)return;\n  const sequence=++nfcPhotoSequence;")

# Use the native image-only chooser. Browsers that supply their own Files UI
# can also receive a photo copied from the gallery on an explicit user gesture.
replace(
    "nfcPhotoInput.addEventListener('change',()=>queueNfcPhoto(nfcPhotoInput.files?.[0]));",
    """nfcPhotoInput.addEventListener('change',()=>{
      const photo=nfcPhotoInput.files[0];
      nfcPhotoInput.value='';
      if(photo)queueNfcPhoto(photo);
    });
    const paste=document.getElementById('nfcPastePhoto');
    if(navigator.clipboard?.read){
      paste.hidden=false;
      paste.addEventListener('click',async ()=>{
        const profile=state.nfcProfile,sequence=nfcPhotoSequence;
        const current=()=>document.getElementById('petProfile').classList.contains('active')&&profile===state.nfcProfile&&sequence===nfcPhotoSequence;
        const status=document.getElementById('nfcPhotoStatus');
        try{
          const items=await navigator.clipboard.read();
          for(const item of items){
            const type=item.types.find(type=>type.startsWith('image/'));
            if(!type)continue;
            const photo=await item.getType(type);
            if(current())queueNfcPhoto(photo);
            return;
          }
          if(current())status.textContent=TsunI18n.locale==='en'?'Copy a photo from your photo library first.':'請先在相簿複製一張照片。';
        }catch{
          if(current())status.textContent=TsunI18n.locale==='en'?'Paste unavailable. Use Choose from photos.':'未能貼上，請點「從相簿選擇」。';
        }
      });
    }""",
)

# Keep both decisions together on the review page and open the two-sided proof on entry.
edit = '<button class="secondary" data-go="info">返回修改</button>'
replace('<div class="action-row confirm-preview-actions">'+edit+'</div>', '')
replace('<button type="button" class="primary" id="reviewToNfc">', edit+'<button type="button" class="primary" id="reviewToNfc">')
replace('if(active){setOpen(false);prepareViews();}', 'if(active)prepareViews();')
replace('active=true;setOpen(false);prepareViews();', 'active=true;setOpen(true);prepareViews();')

# Fit the final painted Chinese owner glyphs (including stroke and tracking).
replace(
    "  const sharedNameOffset=chinese?4:-2;\n  const centreY=chinese?band.visualCy:compactLatinBandCenter(band,ink);",
    """  const ownerChinese=chinese&&svg.dataset.nameRole==='owner';
  const sharedNameOffset=ownerChinese?0:chinese?4:-2;
  let centreY=chinese?band.visualCy:compactLatinBandCenter(band,ink);
  if(ownerChinese){
    // Derive the safe vertical interval from every painted point in the name.
    let low=-Infinity,high=Infinity;
    for(const [x,y] of ink.pixels){
      const column=Math.round(band.cx+(x-ink.x)*matrix.a/scale);
      if(column<band.left||column>band.right||band.top[column]<0)return false;
      const dy=(y-ink.y)*matrix.d/scale;
      low=Math.max(low,band.top[column]+3-dy);
      high=Math.min(high,band.end[column]-3-dy);
    }
    if(low>high)return false;
    centreY=Math.max(low,Math.min(high,band.visualCy-3));
  }""",
)
replace(
    """    if(!svg.isConnected)return;
    alignNameToBand(board,svg,band,job.ink);
    svg.style.visibility='visible';""",
    """    if(!svg.isConnected)return;
    if(svg.dataset.nameRole==='owner'&&/[\\u3400-\\u9fff]/.test(textPath.textContent||'')&&board.getBoundingClientRect().width){
      for(let attempt=0;attempt<12&&!alignNameToBand(board,svg,band,job.ink);attempt++){
        text.style.fontSize=(parseFloat(text.style.fontSize)*.92)+'px';
        job.ink=await nameInkBounds(svg);
        if(!svg.isConnected)return;
      }
    }
    alignNameToBand(board,svg,band,job.ink);
    svg.style.visibility='visible';""",
)

# Re-measure only with real dimensions. Mobile navigation uses the canonical
# middle copy directly, so a tap cannot leave a pending seek across a wrap.
replace(
    "      const oldCycle=cycle;\n      cycle=buttons[1]",
    "      if(!rail.clientWidth)return;\n      const oldCycle=cycle;\n      cycle=buttons[1]",
)
replace(
    "      const offset=rail.scrollLeft,limit=pathWidth*pathSlope/2+70;",
    "      if(!rail.clientWidth)return;\n      const offset=rail.scrollLeft,limit=pathWidth*pathSlope/2+70;",
)
replace(
    """      const card=buttons[index].getBoundingClientRect(),viewport=rail.getBoundingClientRect();""",
    """      if(!rail.clientWidth)return;
      if(compactBooks){
        if(!cycle||pathWidth!==rail.clientWidth)measure();
        seek=null;floatOffset=null;subpixel=0;
        const slot=buttons[index].parentElement;
        rail.scrollLeft=slot.offsetLeft+(slot.offsetWidth-rail.clientWidth)/2;
        paintPath();
        return;
      }
      const card=buttons[index].getBoundingClientRect(),viewport=rail.getBoundingClientRect();""",
)
replace(
    "    measure();select(0,false);\n    return {start:startFlow",
    """    const railSize=new ResizeObserver(()=>{
      if(rail.clientWidth&&rail.clientWidth!==pathWidth){measure();startFlow();}
    });
    railSize.observe(rail);
    measure();select(0,false);
    return {start:startFlow""",
)

replace('</head>', """<meta name="color-scheme" content="only light">
<style id="tsun-android-compatibility">
:root{color-scheme:only light}
.front-slot-card .charm-choice .decor-asset-icon{
  display:grid;place-items:center;box-sizing:border-box;
  margin:0;padding:0;width:34px;height:34px;overflow:visible
}
.front-slot-card .charm-choice .decor-asset-art{width:100%;height:100%;margin:0}
#nfcDraftCard .nfc-portrait-upload{display:grid;justify-items:center;margin-top:10px}
.nfc-portrait-choose{
  position:relative;display:inline-grid;place-items:center;box-sizing:border-box;
  min-height:44px;padding:8px 18px;border-radius:999px;background:#fff;color:#24485a;
  border:1px solid #bbd4e0;font-size:13px;line-height:1.3;font-weight:600;cursor:pointer
}
.nfc-portrait-choose input{position:absolute;inset:0;width:100%;height:100%;opacity:0;margin:0;cursor:pointer}
.nfc-portrait-choose:focus-within{outline:3px solid #397b95;outline-offset:3px}
#nfcDraftCard .nfc-portrait-upload small{color:var(--pet-primary-text)}
#nfcPastePhoto:not([hidden]){display:inline-block}
#nfcPastePhoto{min-height:44px;border:0;background:transparent;color:var(--pet-primary-text);font:inherit;font-size:13px;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
#confirm .review-next-actions{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.3fr);gap:8px;align-items:stretch}
#confirm .review-next-actions p{grid-column:1/-1;margin:0}
#confirm .review-next-actions button{min-height:48px;line-height:1.2;padding:10px;white-space:normal}
#confirm .review-next-actions .primary{background:#24495d;color:white}
#confirm .review-next-actions .secondary{border:1px solid #7998a7;background:white;color:#24495d}
#confirm .tag-finale.is-open #finaleToggle{min-height:44px;padding:6px 12px;background:rgba(20,42,44,.75);border:0;box-shadow:none;color:white;font-size:13px;font-weight:500}
#confirm .tag-finale.is-open #finaleToggle span{display:none}
@media (max-width:760px),(pointer:coarse) and (max-height:600px){
  #confirm.active{padding-bottom:calc(96px + env(safe-area-inset-bottom))}
  #confirm.active .review-next-actions{position:fixed;inset:auto 0 0;z-index:85;margin:0;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:white;border-top:1px solid #dae7ee}
  #confirm .review-next-actions p{display:none}
  body.tsun-review-open #tsunMusicBtn{bottom:calc(86px + env(safe-area-inset-bottom))!important}
}
#nfcPhotoStatus:empty{display:none}
html[lang=en] .nfc-pick-zh,html[lang=zh-Hant] .nfc-pick-en{display:none}
</style></head>""")
page.write_text(source)
