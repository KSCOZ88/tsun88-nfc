'use strict';
const escape=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const fail = (status, code) => Object.assign(new Error(code), {status});
function formatTime(time, zone, en) {
  const options = {year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit',
    second:'2-digit', hourCycle:'h23', timeZoneName:'shortOffset'};
  const format = timeZone => new Intl.DateTimeFormat(en ? 'en-GB' : 'zh-HK', {...options,timeZone}).format(time);
  try { if (typeof zone === 'string' && zone.length <= 80) return format(zone); } catch {}
  return format('Asia/Hong_Kong');
}

function makeMessage(owner, body, now) {
  const en = owner.lang === 'en', location = body.kind === 'location';
  const name = String(owner.pet || (en ? 'Your pet' : '你的寵物')).replace(/[\r\n]+/g,' ').slice(0,80);
  const subject = '[8TSUN8] ' + (location
    ? en ? 'A location was shared for ' + name : '有人分享了 ' + name + ' 的發現位置'
    : en ? name + '’s profile was opened' : '有人打開了 ' + name + ' 的寵物檔案');
  let time = now, map, detail;
  if (location) {
    const {latitude, longitude, accuracy, timestamp} = body;
    if (![latitude,longitude,accuracy,timestamp].every(Number.isFinite) ||
        Math.abs(latitude)>90 || Math.abs(longitude)>180 || accuracy<0 ||
        timestamp<now-10*60*1000 || timestamp>now+2*60*1000) throw fail(422,'invalid_position');
    time = timestamp;
    map = 'https://www.google.com/maps/search/?api=1&query=' + latitude.toFixed(6) + '%2C' + longitude.toFixed(6);
    const meters = Math.max(1, Math.ceil(accuracy));
    detail = en ? 'Estimated accuracy: about ' + meters + ' m' : '手機估計誤差：約 ' + meters + ' 米';
  }

  const title=location?(en?'Location shared':'收到位置分享'):(en?'Profile opened':'有人查看了檔案');
  const intro=location?(en?'The finder shared their phone’s approximate location.':'拾獲者已分享手機當時的大概位置。'):(en?'Someone opened '+name+'’s profile. No location was shared.':'有人開啟了 '+name+' 的檔案，這封通知未附位置。');
  const note=en?'If the finder shares a location, we’ll email you again.':'如對方選擇分享位置，你會再收到一封電郵。';
  const when=formatTime(time,body.zone,en);
  const label=en?'Open in Google Maps':'在 Google 地圖查看';
  const bg=location?'#def6ea':'#e2f3ff',ink=location?'#135f4d':'#205676';
  const attachments=[];
  function image(file,id){
    if(!file)return '';
    if(file.preview)return file.preview;
    attachments.push({...file,content_id:id+'@8tsun8.com'});
    return 'cid:'+id+'@8tsun8.com';
  }
  const face=image(owner.portrait,'portrait'),tile=location&&image(owner.thumbnail,'location');
  const html=`<table width="100%" role="presentation" cellspacing="0" cellpadding="0" style="max-width:480px;margin:auto;border-radius:20px;background:${bg};font:15px/1.4 Arial,sans-serif;color:#203f4d;text-align:center;overflow-wrap:anywhere"><tr><td style="padding:14px 12px 10px;text-align:center">
  <div style="font-size:12px;letter-spacing:2px;font-weight:bold;color:${ink}">🐾 8TSUN8 🐾</div>
  <div style="margin:10px auto 8px">${face?`<img width="48" height="48" alt="" src="${face}" style="vertical-align:middle;object-fit:contain;margin-right:8px">`:''}<strong style="font-size:19px;vertical-align:middle">${escape(name)}</strong></div>
  <div style="background:#fff;border-radius:14px;padding:12px;text-align:left">
  <div style="font-size:20px;font-weight:bold;line-height:1.2;color:${ink}">${title}</div>
  <div style="margin:6px 0 9px;font-size:14px">${escape(intro)}</div>
  ${tile?`<a href="${escape(map)}"><img src="${tile}" width="100%" alt="${label}" style="width:100%;max-width:400px;border-radius:10px;display:block"></a><div style="font-size:10px;text-align:right;color:#506775">© <a href="https://www.openstreetmap.org/copyright" style="color:#506775">OpenStreetMap</a> contributors</div>`:''}
  <div style="font-size:13px;color:${ink};padding-top:8px;border-top:1px solid ${bg}">${escape(when)}</div>
  ${location?`<div style="font-size:13px;margin:4px 0 11px">${detail}</div><a style="display:block;background:#125e50;color:#fff;text-decoration:none;text-align:center;font-weight:bold;padding:12px 4px;border-radius:24px;font-size:14px" href="${escape(map)}">${label} ↗</a>`:`<div style="font-size:13px;margin-top:9px;color:#456378">${note}</div>`}
  </div><div style="margin-top:10px;font-size:12px;color:${ink}">${en?'One more way home.':'給牠多一個回家的辦法。'}</div></td></tr></table>`;
  return {subject,html,text:[intro,when,...(location?[detail,map]:[note]),'8TSUN8 PET TAG'].join('\n'),attachments};
}
module.exports={makeMessage};
