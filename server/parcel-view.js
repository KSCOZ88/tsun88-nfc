'use strict';
// Shared by the owner portal, mail renderer and isolated demo.
(function(root){
function tracking(carrier,number,en){
 const key=String(carrier||'').toLowerCase().replace(/[\s._-]/g,'');
 const n=encodeURIComponent(String(number||'').trim());
 if(!n)return '';
 if(/^(sf|sfexpress|sfexpresshk|順豐|顺丰|順豐速運|顺丰速运|順豐快遞|顺丰快递)$/.test(key))return 'https://htm.sf-express.com/HK/'+(en?'EN':'ZF')+'/dynamic_function/waybill/?billno='+n;
 if(/^(hkpost|hongkongpost|香港郵政|香港邮政|香港郵局|speedpost|特快專遞)$/.test(key))return 'https://www.hongkongpost.hk/'+(en?'en':'tc')+'/mail_tracking/index.html?mailno='+n;
 if(/^dhl(express)?$/.test(key))return 'https://www.dhl.com/hk-'+(en?'en':'zh')+'/home/tracking.html?tracking-id='+n;
 if(key==='ups')return 'https://www.ups.com/track?loc='+(en?'en_HK':'zh_HK')+'&tracknum='+n;
 if(/^fedex(express)?$/.test(key))return 'https://www.fedex.com/fedextrack/?trknbr='+n;
 return '';
}
function message({id,carrier,number,en,image,demo=false}){
 const t=(zh,eng)=>en?eng:zh;
 const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const subject=t('你的 8TSUN8 名牌已寄出','Your 8TSUN8 tag is on its way');
 const target=tracking(carrier,number,en);
 const detail='https://www.8tsun8.com/owner.html?view=order&lang='+(en?'en':'zh-Hant')+'&order='+encodeURIComponent(id);
 const label=target?t('追蹤包裹','Track my order'):t('查看訂單進度','View my order');
 const note=t('物流紀錄可能稍後才會顯示。如有需要，請在速遞網站輸入上述運單號碼。','Tracking may take a little time to appear. Enter the number above if the carrier asks for it.');
 const order=t('訂單編號','Order'),waybill=t('運單號碼','Tracking number');
 const text=[subject,order+' '+id,carrier,waybill+' '+number,label+' '+(target||detail),note,detail].join('\n');
 const html=`<div lang="${en?'en':'zh-Hant'}" style="font:16px/1.6 -apple-system,Arial,sans-serif;color:#193e49;text-align:center;background:#f3f9f8;padding:18px 10px">
 <div style="max-width:510px;margin:auto;background:white;border-radius:20px;overflow:hidden">
 <div style="padding:26px 14px;background:#dff2ef"><b style="letter-spacing:4px;color:#165c54">8TSUN8</b>
 <h1 style="font-size:23px;line-height:1.35;margin:14px 0 6px">${subject}</h1>
 <div style="font-size:13px;overflow-wrap:anywhere">${order} · ${escape(id)}</div></div>
 <div style="padding:22px 16px">${image?'<img src="'+escape(image)+'" width="118" style="display:block;height:auto;margin:0 auto 18px" alt="8TSUN8">':''}
 <div style="font-size:18px;font-weight:bold;overflow-wrap:anywhere">${escape(carrier)}</div>
 <div style="margin-top:12px;font-size:13px;color:#526a70">${waybill}</div>
 <b style="font-size:19px;overflow-wrap:anywhere">${escape(number)}</b>
 <div style="margin:21px 0 12px"><a href="${demo?'#demo-track':escape(target||detail)}" style="display:inline-block;padding:13px 32px;background:#12665a;border-radius:30px;text-decoration:none;color:white;font-weight:bold">${label} →</a></div>
 <p style="font-size:13px;color:#506970">${note}</p>
 ${target?'<a style="color:#206257;font-size:14px" href="'+(demo?'#demo-order':escape(detail))+'">'+t('查看訂單進度','View order progress')+'</a>':''}
 </div></div></div>`;
 return {subject,text,html};
}
const api={tracking,message};
if(typeof module==='object')module.exports=api;else root.ParcelView=api;
})(globalThis);
