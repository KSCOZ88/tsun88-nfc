const fs=require('fs'),PDF=require('pdfkit');
const face=fs.readFileSync('scripts/build-storefront.py','utf8').match(/const dog='<img src="(data:image\/webp;base64,[^"]+)"/)[1];
fs.writeFileSync('dist/size-lucky.svg',`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 380 500" width="380" height="500">
<rect x="0" y="0" width="380" height="500" rx="66" fill="#2988c2"/>
<rect width="380" height="403" rx="65" fill="#2ea36b"/>
<circle cx="190" cy="42" r="19" fill="#174f44"/><circle cx="190" cy="44" r="15" fill="#eff8f8"/>
<g font-family="Arial,sans-serif" font-weight="bold" text-anchor="middle" fill="white"><text x="190" y="106" font-size="43" letter-spacing="4">8 TSUN 8</text>
<image x="39" y="119" width="302" height="263" xlink:href="${face}"/>
<text x="190" y="474" font-size="78" letter-spacing="7">LUCKY</text></g></svg>`);
for(const en of [false,true]){
 const doc=new PDF({size:'A4',margin:0}),mm=72/25.4;
 doc.pipe(fs.createWriteStream('dist/tag-size-'+(en?'en':'zh')+'.pdf'));
 const t=(a,b)=>en?b:a;
 function centered(v,y,s){doc.fontSize(s).text(v,0,y*mm,{align:'center',width:210*mm})}
 doc.fillColor('#225957').font('Helvetica-Bold');centered('8 T S U N 8',24,16);
 if(!en)doc.font('node_modules/@embedpdf/fonts-tc/fonts/NotoSansHant-Regular.otf');
 centered(t('名牌試戴紙樣','Life-size tag template'),41,22);
 centered(t('以原尺寸列印（100%），請勿選擇「符合頁面」。','Print at actual size (100%). Do not fit to page.'),61,12);
 doc.strokeColor('#235c5a').lineWidth(.45).roundedRect(86*mm,87*mm,38*mm,50*mm,6.6*mm).stroke();
 doc.circle(105*mm,91.3*mm,1.6*mm).stroke();centered('8TSUN8',105,15);centered('38 × 50 mm',117,11);
 centered(t('沿外框剪下，放在項圈或胸背帶旁比較大小。','Cut around the outline and compare with a collar or harness.'),150,12);
 doc.moveTo(80*mm,186*mm).lineTo(130*mm,186*mm).stroke();
 for(let x=80;x<=130;x+=10)doc.moveTo(x*mm,183*mm).lineTo(x*mm,189*mm).stroke();
 centered(t('校準線應為 50 毫米。','Check that the line measures 50 mm.'),195,12);
 doc.end();
}