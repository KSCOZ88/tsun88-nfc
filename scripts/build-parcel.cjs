const fs=require('fs');
const read=p=>fs.readFileSync(p,'utf8'),write=(p,v)=>fs.writeFileSync('dist/'+p,v);
require('./tag-size.cjs');
for(const p of ['tag-size.js','tag-size.css'])write(p,read('scripts/'+p));
write('parcel-view.js',read('server/parcel-view.js'));
const tags='<link rel="stylesheet" href="/tag-size.css"><script src="/tag-size.js"></script>';
const home=read('dist/index.html');
if(!home.includes('details.showModal();'))throw Error('Price dialog missing');
for(const p of ['index.html','index.html.html','tag-preview.html']){
 if(!fs.existsSync('dist/'+p))continue;
 const html=read('dist/'+p);
 if(!html.includes('details.showModal();'))continue;
 write(p,html.replace('</head>',tags+'</head>').replace('details.showModal();',"window.tagSize(details,!document.documentElement.lang.startsWith('zh'));details.showModal();details.scrollTop=0;"));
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
 +read('scripts/parcel-demo.js').replace('__LIST__',list);
 new Function(demo);
 write('parcel-demo.js',demo);
 write('parcel-preview.html',owner.replace('</head>',tags+'</head>').replace('/owner.js','/parcel-demo.js').replace('<title>8TSUN8</title>','<title>8TSUN8 · Preview</title>'));
}