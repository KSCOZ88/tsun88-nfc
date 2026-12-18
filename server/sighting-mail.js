'use strict';
function sightingMail(owner,report,url){
 const en=owner.lang==='en',t=(zh,eng)=>en?eng:zh;
 const clean=s=>String(s||'').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim();
 const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const pet=clean(owner.pet).slice(0,80)||t('你的狗狗','your dog');
 const title=report.found?t('有人表示已找到 '+pet,'Someone may have found '+pet):t('有人見過 '+pet+'！','Someone spotted '+pet+'!');
 const rows=[
  [report.found?t('所在位置','Location'):t('目擊地點','Seen near'),clean(report.area)||t('已標記位置，登入後查看','Map pin saved · Sign in to view')],
  [t('當地時間','Local time'),report.seen.replace('T',' · ')],
  [t('現場相片','Photo'),report.photo?t('1 張，登入後查看','1 photo · Sign in to view'):t('未提供','None provided')]
 ];
 const note=clean(report.note);
 if(note)rows.push([t('路人留言','Message'),note]);
 const label=report.photo&&report.point?t('查看相片及地圖','View photo and map'):report.photo?t('查看相片及線索','View photo and report'):report.point?t('查看地圖及線索','View map and report'):t('查看線索','View report');
 const help=t('登入 NFC 檔案，在「線索與地圖」查看。線索由訪客提供，請先核實。','Sign in and open Tips & map in your NFC profile. Please verify this visitor report.');
 const color=report.found?'#22665b':'#21586b';
 const html='<div style="max-width:480px;margin:0 auto;padding:20px;background:#e8f5f3;border-radius:20px;font:15px/1.5 Arial,sans-serif;color:#183f4a;overflow-wrap:anywhere">'+
  '<div style="font-size:12px;font-weight:bold;letter-spacing:2px;color:'+color+'">8TSUN8 PET TAG</div>'+
  '<h2 style="margin:10px 0 16px;font-size:23px;line-height:1.3">'+esc(title)+'</h2>'+
  '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed;background:#fff;border-radius:14px;color:#183f4a;font:15px/1.5 Arial,sans-serif">'+
  rows.map(([k,v],i)=>'<tr><td width="76" valign="top" style="padding:11px 4px 11px 12px;font-size:13px;color:#42645f;'+(i?'border-top:1px solid #e7efee':'')+'">'+k+'</td><td style="word-break:break-word;padding:10px 10px 10px 2px;'+(i?'border-top:1px solid #e7efee':'')+'">'+esc(v)+'</td></tr>').join('')+
  '</table><a href="'+esc(url)+'" style="display:block;text-align:center;margin-top:18px;background:#20685e;color:white;font-weight:bold;padding:12px;border-radius:24px;text-decoration:none">'+label+' →</a>'+
  '<p style="font-size:13px;margin:12px 0 0;color:#42645f">'+help+'</p></div>';
 return {subject:'8TSUN8 · '+title,html,text:[title,...rows.map(r=>r.join(' · ')),label,url,help].join('\n')};
}
function example(lang){
 return sightingMail({lang,pet:'Lucky'},{area:lang==='en'?'Kowloon Park, East Gate':'九龍公園東門',seen:'2026-12-18T15:45',photo:true,point:true,note:lang==='en'?'Lucky was heading towards the east gate. He looked scared.':'牠正往東門走，看起來有點害怕。'},'/?lang='+lang+'&show=lucky-tip');
}
module.exports={sightingMail,example};
