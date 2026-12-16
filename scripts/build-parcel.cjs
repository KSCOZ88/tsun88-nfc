const fs=require('fs');
const read=p=>fs.readFileSync(p,'utf8'),write=(p,v)=>fs.writeFileSync('dist/'+p,v);
write('parcel-view.js',read('server/parcel-view.js'));
const previous="<p><span class=\"ts-start-en\" lang=\"en\">The tag measures 38 × 50 mm. For a small dog, try holding a piece of paper that size against their collar or harness to see how it fits.</span><span class=\"ts-start-zh\" lang=\"zh-Hant\">狗牌尺寸為 38 × 50 毫米。小型犬也可以佩戴，建議先剪一張同樣大小的紙，放在項圈或胸背帶上比一比。</span></p>";
const answer="<div class=\"lucky-faq-size\" translate=\"no\"><p><span class=\"ts-start-en\" lang=\"en\">The tag measures 38 × 50 mm, excluding the key ring. For small dogs, check how much space there is on the collar or harness.</span><span class=\"ts-start-zh\" lang=\"zh-Hant\">牌身闊 38 毫米、高 50 毫米，不含鑰匙扣。小型犬也可佩戴，建議先看看項圈或胸背帶上有多少空間。</span></p><svg viewBox=\"0 0 310 270\" aria-hidden=\"true\" style=\"display:block;width:100%;max-width:320px;height:auto;margin:12px auto;background:#edf7f7;border-radius:16px\">\n <image href=\"/assets/lucky-custom-pet-tag-front.webp\" x=\"48.8\" y=\"13\" width=\"190.4\" height=\"217.6\"/>\n <g stroke=\"#54787e\" fill=\"none\" stroke-width=\"1.25\"><path d=\"M60 237v17m0-8h51m66 0h51m0-9v17M231 42h19m-10 0v75m0 38v75m-9 0h19\"/></g>\n <g fill=\"#234953\" font-size=\"15\" font-weight=\"600\" text-anchor=\"middle\"><text x=\"144\" y=\"251\">38 mm</text><text x=\"254\" y=\"141\">50 mm</text></g></svg></div>";
const home=read('dist/index.html');
if(!home.includes(previous))throw Error('Missing size FAQ');
for(const p of fs.readdirSync('dist').filter(name=>name.endsWith('.html'))){
 const html=read('dist/'+p);
 if(html.includes(previous))write(p,html.replaceAll(previous,answer));
}
const owner=read('dist/owner.html').replace('<script src="/owner.js">','<script src="/parcel-view.js"></script><script src="/owner.js">');
write('owner.html',owner);
if(process.env.VERCEL_ENV==='preview'){
 const list=home.split("details.querySelector('ul').replaceChildren(...")[1].split('.map(pair=>')[0].trim();
 const source=read('dist/owner.js');
 const demo=source.slice(0,source.indexOf('async function request(')).replace("query.get('staff')==='1'",'true')
 +source.slice(source.indexOf('async function run('),source.indexOf('function render()'))
 +'function render(){demoRender()}\n'
 +source.slice(source.indexOf('// Shared controls'),source.indexOf('window.addEventListener(\'pageshow\''))
 +read('scripts/parcel-demo.js').replace('__SIZE_FAQ__',JSON.stringify(answer)).replace('__LIST__',list);
 new Function(demo);
 write('parcel-demo.js',demo);
 write('parcel-preview.html',owner.replace('</head>','<style>html:lang(zh) .ts-start-en,html:not(:lang(zh)) .ts-start-zh{display:none}</style></head>').replace('/owner.js','/parcel-demo.js').replace('<title>8TSUN8</title>','<title>8TSUN8 · Preview</title>'));
}