"""Build a local, non-navigable copy of the scan layout for final NFC review."""
import json
import re

def install_review(page, public, replace):
    # Share styles, fields and translations. Never include the scan controller,
    # profile fetch, notification flow, or geolocation code.
    styles = re.findall(r'<style[^>]*>(.*?)</style>',public.split('</head>')[0],re.S)
    css = '\n'.join(s for s in styles if '.ts-help-grid' not in s)
    css = re.sub(r'\bbody\b','.scan-body',css.replace(':root',':host'))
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
    review = """
function showScanReview(data,uploaded){
 const content=document.getElementById('orderDocumentContent'),dialog=document.getElementById('orderDocumentDialog');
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
 root.addEventListener('click',e=>{if(e.target.closest('a,#share-scan button'))simulate(e)},true);
 call.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')simulate(e)});
 content.replaceChildren(host);
 if(!dialog.open)dialog.showModal();
 applyProfile(data);
 root.querySelector('[data-copy="lostHelp"]').textContent=en?'Call my owner or share your approximate location.':'請致電我的主人，或分享你的大概位置。';
 share.textContent=en?'Share my location with the owner':'分享位置給主人';
 panel.hidden=false;
 content.scrollTop=0;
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
