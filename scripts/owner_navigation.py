"""Owner shortcuts for the storefront and the shared bilingual birthday picker."""

PERSON = '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a8 6 0 0 1 16 0v1"/>'
PAW = '<ellipse cx="4" cy="10" rx="1.7" ry="2.5"/><ellipse cx="9" cy="5.5" rx="1.7" ry="2.5"/><ellipse cx="15" cy="5.5" rx="1.7" ry="2.5"/><ellipse cx="20" cy="10" rx="1.7" ry="2.5"/><path d="M12 11c-2.7 0-6.6 4.7-6.6 7.1 0 4.9 4.6 2.1 6.6 2.1s6.6 2.8 6.6-2.1C18.6 15.7 14.7 11 12 11Z"/>'
BOX = '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10m-4.5-17.5 9 5V13"/>'
NEXT = '<path d="m9 6 6 6-6 6"/>'

def icon(paths):
    return f'<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" fill="none">{paths}</svg>'

def bilingual(en, zh):
    return f'<span class="ts-start-en" lang="en">{en}</span><span class="ts-start-zh" lang="zh-Hant">{zh}</span>'

LINKS = ''.join(
    f'<a class="ts-owner-link" data-owner-view="{view}" href="/owner.html?view={view}&amp;lang=en">'
    f'{icon(symbol)}{bilingual(en,zh)}{icon(NEXT)}</a>'
    for view, symbol, en, zh in [('profile', PAW, 'Manage NFC Profile', '管理 NFC 檔案'),
                                 ('order', BOX, 'Track My Order', '查詢訂單進度')])

MENU = f'''<div class="ts-owner-tools" translate="no">
<button type="button" id="tsOwnerButton" aria-controls="tsOwnerPanel" aria-expanded="false" aria-label="My orders and NFC profiles">{icon(PERSON)}</button>
<div id="tsOwnerPanel" hidden>{LINKS}</div></div>'''
FOOT = f'''<details class="ts-owner-foot"><summary><h2>{bilingual("My Orders &amp; NFC Profiles", "我的訂單與 NFC 檔案")}</h2></summary>{LINKS}</details>'''

STYLE = """<style>
.ts-owner-tools{position:relative;flex:none}
.ts-journey-header .ts-header-tools{gap:8px}
.ts-journey-header #tsunIntroSound,#tsOwnerButton{display:grid;place-items:center;box-sizing:border-box;width:44px;height:44px;min-width:44px;margin:0;padding:0;cursor:pointer;border-radius:50%;border:1px solid #d9e5e8;background:white;color:#2b4a59;touch-action:manipulation}
.ts-journey-header #tsunIntroSound span{display:none}
.ts-journey-header #tsunIntroSound svg{width:19px;height:19px;stroke-width:1.6}
.ts-journey-header #tsunIntroSound[aria-pressed=false]{color:#697f89}
.ts-journey-header #tsunIntroSound[aria-pressed=false]:after{content:'';position:absolute;display:block;width:25px;height:1.8px;border-radius:2px;background:currentColor;transform:rotate(45deg);box-shadow:0 0 0 1px white}
.ts-journey-header #tsunIntroSound[aria-pressed=true],#tsOwnerButton[aria-expanded=true]{background:#def2f9;border-color:#cde8f1;color:#1d5368}
#tsOwnerPanel[hidden]{display:none}
#tsOwnerPanel{position:absolute;top:calc(100% + 9px);right:0;box-sizing:border-box;width:min(254px,calc(100vw - 24px));padding:5px 14px;background:#fff;border:1px solid #d9e7ea;border-radius:18px;box-shadow:0 10px 28px #24475424;max-height:calc(100dvh - 94px);overflow:auto}
.ts-owner-tools .ts-owner-link,.ts-owner-foot .ts-owner-link{display:flex;align-items:center;gap:11px;color:#244958;text-decoration:none;font:600 15px/1.4 system-ui,sans-serif;letter-spacing:0;min-height:52px;text-align:left;padding:6px 2px}
.ts-owner-link svg{flex:none;color:#236d63;width:20px;height:20px}
.ts-owner-link svg:last-child{margin-left:auto;color:#69848b;width:16px}
#tsOwnerPanel a+a{border-top:1px solid #e2edee}
.ts-owner-foot .ts-owner-link{font-size:14px;min-height:44px;padding:6px 0;font-weight:500}
.ts-owner-foot .ts-owner-link:last-child{margin-bottom:9px}
.ts-owner-link:hover{color:#0e7362}
.ts-owner-tools :is(a,button):focus-visible,.ts-journey-header #tsunIntroSound:focus-visible{outline:2px solid #357785;outline-offset:1px}
@media(min-width:761px){.ts-help-grid:has(.ts-owner-foot){grid-template-columns:1.4fr 1fr 1fr 1fr;gap:clamp(14px,2.5vw,38px)}}
@media(min-width:761px) and (max-width:990px){.ts-help-grid:has(.ts-owner-foot){grid-template-columns:1fr 1fr}.ts-journey-header .ts-journey-steps{display:none}}
@media(max-width:760px){.ts-journey-header .ts-header-tools{gap:5px}}
@media(max-width:369px){.ts-journey-header{padding-inline:8px}.ts-journey-header .ts-header-tools{gap:3px}.ts-journey-header .ts-intro-wordmark{gap:3px;font-size:11px;letter-spacing:.06em}.ts-journey-header .ts-intro-paw{width:22px;height:22px}.ts-journey-header .ts-language-switch button{min-width:34px;padding-inline:4px}}
</style>"""

BEHAVIOR = """<script>
(()=>{
 const button=document.getElementById('tsOwnerButton'), panel=document.getElementById('tsOwnerPanel');
 const tools=button.parentElement,gate=document.getElementById('tsunEnterGate');
 function show(open){
  panel.hidden=!open;
  button.setAttribute('aria-expanded',String(open));
 }
 function localize(){
  const zh=document.documentElement.lang.startsWith('zh');
  button.title=zh?'我的訂單與 NFC 檔案':'My Orders & NFC Profiles';
  button.setAttribute('aria-label',button.title);
  document.querySelectorAll('[data-owner-view]').forEach(a=>{
   a.href='/owner.html?view='+a.dataset.ownerView+'&lang='+(zh?'zh-Hant':'en');
  });
  show(false);
 }
 localize();
 window.addEventListener('tsun-language-change',localize);
 button.addEventListener('click',()=>show(panel.hidden));
 panel.addEventListener('click',e=>{if(e.target.closest('a'))show(false)});
 function outside(e){if(!panel.hidden&&!tools.contains(e.target))show(false)}
 document.addEventListener('pointerdown',outside,true);
 document.addEventListener('focusin',outside,true);
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!panel.hidden){e.preventDefault();e.stopPropagation();show(false);button.focus({preventScroll:true})}
 },true);
 gate.addEventListener('scroll',()=>{if(!panel.hidden)show(false)},{passive:true});
 window.addEventListener('pagehide',()=>show(false));
})();
</script>"""

def navigation(page):
    sound = page.index('<button id="tsunIntroSound"')
    insert = page.index('</button>', sound) + len('</button>')
    page = page[:insert] + MENU + page[insert:]
    grid = '<div class="ts-help-grid" translate="no">'
    insert = page.index(grid, page.index('<footer class="ts-home-help">')) + len(grid)
    page = page[:insert] + FOOT + page[insert:]
    return page.replace('</head>', STYLE+'</head>',1).replace('</body>', BEHAVIOR+'</body>',1)

CALENDAR_STYLE = """<style>
#lt-demo .up-list input[hidden],.groups input[hidden]{display:none!important}
#lt-demo .up-list .ts-birthday,.groups .ts-birthday{
 appearance:none;display:flex;align-items:center;justify-content:space-between;width:100%;min-width:0;
 box-sizing:border-box;border:1px solid #d3e5e7;background:white;color:#203f4d;font:400 16px/1.3 system-ui;
 letter-spacing:0;cursor:pointer;text-align:left;margin:4px 0 0;padding:0 9px;height:43px;border-radius:10px}
.groups .ts-birthday{height:49px;border-radius:12px;margin-top:6px;padding:0 11px;border-color:#cddfdf}
.ts-birthday:after{content:'';width:18px;height:18px;background:center/contain no-repeat url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23456570' stroke-width='1.7' stroke-linecap='round'%3E%3Crect x='3' y='5' width='18' height='16' rx='3'/%3E%3Cpath d='M7 3v4m10-4v4M3 10h18'/%3E%3C/svg%3E")}
.ts-birthday:focus-visible{outline:2px solid #317485;outline-offset:2px}
#nfcBirthDateDialog button{min-height:0}
#nfcBirthDateDialog .date-days button:not([aria-pressed=true]):not(:hover){background:transparent}
</style>"""

def shared_calendar(page, output, preview):
    """Use the existing customizer's dialog and stylesheet in both profile editors."""
    from pathlib import Path
    start = page.index('<style id="tsun-birthday-calendar-R83">')
    script = page.index('<script id="tsun-birthday-calendar-script-R83">', start)
    end = page.index('</script>', script) + len('</script>')
    calendar = page[start:script] + CALENDAR_STYLE + '<script>\n' + Path('scripts/birthday.js').read_text() + '</script>'
    for filename in (['owner.html', 'owner-sample.html'] if preview else ['owner.html']):
        path = output / filename
        path.write_text(path.read_text().replace('<script src="/owner',calendar+'\n<script src="/owner',1))
    return page[:start] + calendar + page[end:]
