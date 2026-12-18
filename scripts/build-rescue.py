"""Run after the storefront build. Only patch owner profiles and the public tag."""
import os
from pathlib import Path
from shutil import copyfile
out = Path('dist')
def patch(file, old, new):
    path = out/file
    data = path.read_text()
    assert data.count(old)==1, (file,old)
    path.write_text(data.replace(old,new))
copyfile('node_modules/qrcode-generator/dist/qrcode.js',out/'pet-qr.js')
for asset in ('rescue.js','rescue.css','rescue-scan.js'):
    copyfile(Path('scripts')/asset,out/asset)
def wire(owner, scan, demo=False):
    patch(owner+'.html','</head>','<link rel="stylesheet" href="/rescue.css"></head>')
    patch(owner+'.html','<script src="/'+owner+'.js">','<script src="/pet-qr.js"></script><script src="/rescue.js"></script><script src="/'+owner+'.js">')
    patch(owner+'.js','\n edit();\n}', '\n if(!admin) mountRescue('+str(demo).lower()+');\n edit();\n}')
    patch(scan, 'function applyProfile(data) {','function applyProfile(data) {\n  queueMicrotask(()=>window.rescueScan?.(data,'+('null' if demo else 'slug')+'));')
    patch(scan,'</head>','<script src="/rescue-scan.js"></script></head>')
wire('owner','lucky88.html')
if os.environ.get('VERCEL_ENV')=='preview':
    wire('owner-sample','owner-result.html',True)
    patch('owner-result.html',"sample.profile_language = saved.profile_language || prefs;", """sample.profile_language = profileParams.get('lang') || saved.profile_language || prefs;
if (sample.pet_name==='Lucky') sample.breed=sample.profile_language==='en'?'Mixed breed':'唐狗';""")

preview=os.environ.get('VERCEL_ENV')=='preview'
for asset in ('trail.js','trail.css','trail.html','lost-districts.js','lost-pets.js','lost-pets.css','lost-pets.html'):
    copyfile(Path('scripts')/asset,out/asset)
if preview:
    for f in ('lost-pets.html','trail.html','owner-sample.html'):
        patch(f,'<html ','<html data-trial ')
for f in (['owner-sample.html'] if preview else ['owner.html']):
    patch(f,'</head>','<link rel="stylesheet" href="/trail.css"></head>')
    patch(f,'<script src="/rescue.js">','<script src="/lost-districts.js"></script><script src="/trail.js"></script><script src="/rescue.js">')

# Review assets use the same phone-free artwork as the owner's poster.
copyfile('scripts/ig-review.html',out/'ig-review.html')
if preview:
    patch('ig-review.html','<html ','<html data-preview ')
art=Path('scripts/rescue.js').read_text().split("qr=qrcode(0,'M')",1)[1].split('const blob=await',1)[0]
(out/'ig-review.js').write_text(Path('scripts/ig-review.js').read_text().replace('__CANVAS__',"qr=qrcode(0,'M')"+art))
patch('merchant-portal.html','<nav class="merchant-portal-menu">','<nav class="merchant-portal-menu"><a id="merchantIg" href="/ig-review.html">Instagram 尋狗啟事審核</a>')
patch('assets/tsun-merchant-portal.js','document.documentElement.lang = locale;',"""document.documentElement.lang = locale;
    const igLink=document.getElementById('merchantIg');
    igLink.textContent=local('Instagram 尋狗啟事審核','Instagram requests');
    igLink.href='/ig-review.html?lang='+locale;""")
