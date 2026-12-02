'use strict';
const fs=require('node:fs');
const {PNG}=require('pngjs');

const colours=[
  ['green','#16ae67','綠色','Green'], ['red','#e83328','紅色','Red'],
  ['white','#ffffff','白色','White'], ['blue','#26a7e1','藍色','Blue'],
  ['orange','#f39820','橙色','Orange'], ['yellow','#f5ca24','黃色','Yellow'],
  ['pink','#e886b4','粉色','Pink'], ['grey','#dcdddd','灰色','Grey']
].map(([id,hex,zh,en])=>({id,hex,zh,en}));

function replaceOnce(source,old,replacement){
  if(!source.includes(old)||source.indexOf(old)!==source.lastIndexOf(old))throw Error('Board colour build anchor: '+old.slice(0,80));
  return source.replace(old,()=>replacement);
}
function read(file){return fs.readFileSync(file,'utf8');}
const mask=PNG.sync.read(fs.readFileSync('scripts/board-colour-mask.png'));
const rgb=hex=>hex.slice(1).match(/../g).map(c=>parseInt(c,16));
function writeBoard(file,upper,lower){
  const ink=upper.id==='white'?lower.hex:'#ffffff';
  const tones=[upper.hex,lower.hex,ink].map(rgb);
  const out=new PNG({width:mask.width,height:mask.height});
  for(let i=0;i<out.data.length;i+=4){
    out.data[i+3]=mask.data[i+3];
    if(!out.data[i+3])continue;
    const a=mask.data[i],b=mask.data[i+1],c=mask.data[i+2],total=a+b+c;
    for(let k=0;k<3;k++)out.data[i+k]=Math.round((a*tones[0][k]+b*tones[1][k]+c*tones[2][k])/total);
  }
  fs.writeFileSync(file,PNG.sync.write(out));
}

let page=read('index.html'),profile=read('lucky88.html');
const paletteLine=page.match(/  const palettes=(\{[^\n]+\});/);
const palettes=JSON.parse(paletteLine[1]);
const existing=new Set(Object.values(palettes).map(p=>p.primary+p.accent));
const variants={};
const productLabelsFile='assets/tsun-merchant-product-labels.js';
const productLabels=JSON.parse(read(productLabelsFile).match(/=\s*(\{.*\});/s)[1]);
const localeTag=page.match(/<script[^>]+id="tsun-locale-data"[^>]*>(.*?)<\/script>/s);
const locales=JSON.parse(localeTag[1]);
fs.mkdirSync('assets/board-colours',{recursive:true});
for(const upper of colours)for(const lower of colours){
  if(existing.has(upper.hex+lower.hex)||(upper.id==='white'&&lower.id==='white'))continue;
  const key='mix-'+upper.id+'-'+lower.id;
  const src='/assets/board-colours/'+key+'.png';
  writeBoard(src.slice(1),upper,lower);
  const label=upper.zh+' × '+lower.zh,english=upper.en+' × '+lower.en;
  variants[key]={label,description:label,front:src,back:src,nameColor:lower.id==='white'?upper.hex:'#ffffff'};
  palettes[key]={primary:upper.hex,accent:lower.hex};
  locales.en[label]=english;locales.zh[label]=label;
  productLabels.colours[key]=[label,english];
}
// Legacy grey plates have the logo in the accent colour. Match the new
// lettering rule in both the on-screen board and the production artwork.
const correctedArt={};
for(const [key,palette] of Object.entries(palettes)){
  if(!/^grey[2-7]$/.test(key))continue;
  const src='/assets/board-colours/'+key+'.png';
  writeBoard(src.slice(1),colours.find(c=>c.hex===palette.primary),colours.find(c=>c.hex===palette.accent));
  correctedArt[key]={front:src,back:src};
}
const sharedPalette='  const palettes='+JSON.stringify(palettes)+';';
page=replaceOnce(page,paletteLine[0],sharedPalette);
profile=replaceOnce(profile,paletteLine[0],sharedPalette);
page=replaceOnce(page,localeTag[0],localeTag[0].replace(localeTag[1],()=>JSON.stringify(locales)));
page=replaceOnce(page,'function currentBaseVariant(){','Object.assign(baseVariants,'+JSON.stringify(variants)+');\nfor(const [key,art] of Object.entries('+JSON.stringify(correctedArt)+'))Object.assign(baseVariants[key],art);\nfunction currentBaseVariant(){');
const picker=read('scripts/board-colour-picker.js').replace('__BOARD_COLOURS__',JSON.stringify(colours))
  .replace('__REFERENCE_GEOMETRY__',read('scripts/board-reference-geometry.json').trim());
const start=page.indexOf('function renderBaseLibrary(){'),end=page.indexOf('function syncNfcBreedFromSelection(){',start);
if(start<0||end<0)throw Error('Cannot locate board selector');
page=page.slice(0,start)+picker+'\n'+page.slice(end);
page=replaceOnce(page,'  bindBaseOptions();','');
page=replaceOnce(page,"  document.querySelectorAll('[data-base-variant]').forEach(btn=>btn.classList.toggle('active',btn.dataset.baseVariant===state.baseVariant));",'');
const oldPanel=page.match(/(<div class="panel" id="panel-base">)[\s\S]*?(?=\s*<div class="panel" id="panel-face">)/);
if(!oldPanel)throw Error('Cannot locate initial board cards');
page=replaceOnce(page,oldPanel[0],oldPanel[1]+'</div>');
page=replaceOnce(page,"{selector:'#breedCategoryTabs',kind:'breed',panel:document.getElementById('panel-face')},\n  {selector:'.base-color-tabs',kind:'colours',panel:document.getElementById('panel-base')}","{selector:'#breedCategoryTabs',kind:'breed',panel:document.getElementById('panel-face')}");
page=replaceOnce(page,"const hasFilters = ['face','base'].includes(active.dataset.tab);","const hasFilters = active.dataset.tab==='face';");
page=replaceOnce(page,'</head>','<style>'+read('scripts/board-colour-picker.css')+'</style>\n</head>');
// Custom plates share the exact outline and name curve of green1. Looking up
// that geometry also works when both printed layers have the same solid colour.
page=replaceOnce(page,'async function nameBandGeometry(bg){','async function nameBandGeometry(bg){\n  if(customBoardSources.has(bg.getAttribute(\'src\')))return referenceBoardGeometry;');
page=replaceOnce(page,"if(top[175]<0)throw new Error('Cannot identify name band');","if(top[175]<0)return referenceBoardGeometry;");
page=replaceOnce(page,'const p=ctx.getImageData(0,0,1000,600).data;', 'const p=ctx.getImageData(0,0,1000,600).data; c.width=c.height=0;');
page=replaceOnce(page,'!measuredTagBoards.has(tagArtKey(bg))','(!measuredTagBoards.has(tagArtKey(bg))&&!customBoardSources.has(bg.getAttribute(\'src\')))');
const inks=page.match(/\/\/ Exact solid colours sampled from the lower bands[\s\S]+?(?=function currentOwnerNameInk\()/);
if(!inks)throw Error('Missing ink functions');
page=replaceOnce(page,inks[0],`function currentBackInk(){
  const {primary,accent}=decorBoardPalette();
  return primary==='#ffffff'?accent:'#ffffff';
}
function currentNameInk(){
  const {primary,accent}=decorBoardPalette();
  return accent==='#ffffff'?primary:'#ffffff';
}
`);
fs.writeFileSync('index.html',page);
fs.writeFileSync('lucky88.html',profile);
fs.writeFileSync(productLabelsFile,'window.TsunMerchantProductLabels = '+JSON.stringify(productLabels)+';\n');
