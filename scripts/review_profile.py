"""Build a local, non-navigable copy of the scan layout for final NFC review."""
import json
import re

def install_review(page, public, replace):
    # Share styles, fields and translations. Never include the scan controller,
    # profile fetch, notification flow, or geolocation code.
    styles = re.findall(r'<style[^>]*>(.*?)</style>',public.split('</head>')[0],re.S)
    css = '\n'.join(s for s in styles if '.ts-help-grid' not in s)
    css = re.sub(r'\bbody\b','.scan-body',css.replace(':root[data-pet-palette]',':host([data-pet-palette])').replace(':root',':host'))
    markup = public[public.index('<header class="hero">'):public.index('<div class="profile-status"')]
    markup = re.sub(r' href="[^"]*"','',markup)
    markup = re.sub(r'(<[^>]+data-field="[^"]+"[^>]*>)[^<]*',r'\1',markup)
    frame = '<style>'+css+"""
    :host{display:block;text-align:left;font-size:16px;letter-spacing:normal}
    .scan-body{padding-bottom:16px}
    #lostAction,#share-scan button{cursor:pointer}
    #lostAction:focus-visible{outline:3px solid #225469;outline-offset:3px}
    </style><div class="scan-body">"""+markup+'</div>'
    js = public[public.index('const fieldMap='):public.index('async function loadLockedProfile()')]
    js = js.replace('document.documentElement','host').replace('document.title','previewTitle')
    js = js.replace('document.querySelector','root.querySelector').replace('document.getElementById','root.getElementById')
    js = js.replace("el.href = 'tel:' + number","el.dataset.canCall = 'true'").replace("getAttribute('href')","hasAttribute('data-can-call')")
    js = replace(js,"lostAction.href = ownerTel || '#emergency';","lostAction.setAttribute('role','button');lostAction.tabIndex=0;")
    js = replace(js,"const root=document.querySelector('.hero');".replace('document.', 'root.'),"const hero=root.querySelector('.hero');")
    js = replace(js,"{root,avatar:root.querySelector('.avatar'),petName:name,language}",
                 "{root:hero,avatar:hero.querySelector('.avatar'),petName:name,language,dialog,photoUrl:data.photo_data,preserveFraming:uploaded}")
    js = replace(js,"mountProfileGreeting(name,language);","if(!sample)mountProfileGreeting(name,language);")
    js = replace(js,"copy.found(name, Boolean(ownerTel))","copy.found(name, sample || Boolean(ownerTel))")
    review = """
function renderScanPreview(content,data,{dialog,uploaded=false,sample=false,compact=false}={}){
 const host=document.createElement('div');
 host.translate=false;
 const root=host.attachShadow({mode:'open'});
 const profileParams=new URLSearchParams();
 let previewTitle='';
 root.innerHTML=__TEMPLATE__;
 __RENDER__
 const en=data.profile_language==='en';
 const panel=root.getElementById('share-scan'),call=root.getElementById('lostAction');
 const share=panel.querySelector('button'),status=panel.querySelector('[role=status]');
 const hint=en?'Preview only. No calls, location requests or emails.':'僅供預覽，不會撥號、取得位置或寄出電郵。';
 function simulate(e){e.preventDefault();e.stopPropagation();status.textContent=hint}
 if(!compact)root.addEventListener('click',e=>{if(e.target.closest('a,#share-scan button'))simulate(e)},true);
 call.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();call.click()}});
 content.replaceChildren(host);
 if(dialog&&!dialog.open)dialog.showModal();
 applyProfile(data);
 root.querySelector('[data-copy="lostHelp"]').textContent=en?'Call my owner or share your approximate location.':'請致電我的主人，或分享你的大概位置。';
 share.textContent=en?'Share my location with the owner':'分享位置給主人';
 panel.hidden=false;
 if(sample)root.querySelector('.badge-qr').textContent=en?'NFC pet profile · Demo':'NFC 寵物檔案 · 示範';
 content.scrollTop=0;
 return root;
}
function showScanReview(data,uploaded){
 return renderScanPreview(document.getElementById('orderDocumentContent'),data,{
   dialog:document.getElementById('orderDocumentDialog'),uploaded
 });
}
""".replace('__TEMPLATE__',json.dumps(frame,ensure_ascii=False)).replace('__RENDER__',js)
    for forbidden in ('tel:', 'fetch(', 'geolocation', 'startProfileScan', '<script', 'href='):
        if forbidden in review:
            raise RuntimeError('Unexpected active content in NFC preview: '+forbidden)
    entry='function openChineseProfile(previewOrder=null){'
    return replace(page,entry,review+'\n'+entry+"""
  if(previewOrder&&document.getElementById('orderDocumentDialog').dataset.nfcReview==='true'){
    return showScanReview(petProfilePayload(previewOrder),!!previewOrder.nfcProfile?.photoData);
  }""")


def update_guide(output, page, face, replace):
    """The custom tag landing pages can show a sample without loading checkout."""
    theme = page.split('<script id="tsun88-profile-theme">', 1)[1].split('</script>', 1)[0]
    renderer = page[page.index('function renderScanPreview('):page.index('function showScanReview(')]
    js = """(()=>{
    const sample = document.querySelector('details.nfc-demo');
    sample.addEventListener('toggle',()=>{
        if(!sample.open || sample.querySelector('[data-sample]').firstElementChild)return;
        const en=document.documentElement.lang.startsWith('en');
        renderScanPreview(sample.querySelector('[data-sample]'),{
            pet_name:'Lucky',owner_name:'Simon',owner_phone:'1234 5678',
            photo_data:__FACE__,profile_language:en?'en':'zh-Hant',base_variant:'green1',
            breed:en?'Chinese village dog':'中華田園犬',gender:'male',
            coat_marks:en?'Red-brown':'紅棕色',
            owner_message:en?'If you find me, please help me get home.':'如果你找到我，請幫我回家。'
        },{sample:true});
    });
    """+theme+'\n'+renderer+'\n})();'
    js = js.replace('__FACE__',json.dumps(face))
    (output/'assets/sample-profile.js').write_text(js,encoding='utf-8')
    for path in (output/'custom-pet-tags.html',output/'zh-hant/custom-pet-tags.html'):
        html=path.read_text()
        start=html.index('<div class="nfc-demo-profile">')
        end=html.index('</details>',start)
        html=replace(html,html[start:end],'<div data-sample style="min-width:0;margin-top:14px"></div>')
        path.write_text(replace(html,'</body>','<script defer src="/assets/sample-profile.js"></script></body>'))
