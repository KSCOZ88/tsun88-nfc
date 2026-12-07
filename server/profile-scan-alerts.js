'use strict';

const {postgres} = require('./postgres');
const {sendGmail, GMAIL_ADDRESS} = require('./gmail-mailer');
const {escape} = require('./email-template');

const demoSlug = '8F88C0FFEE88';
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const fail = (status, code) => Object.assign(new Error(code), {status});
const validAddress = value => typeof value === 'string' && value.length <= 254 &&
  /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(value);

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
    : en ? name + '’s pet profile was opened' : '有人打開了 ' + name + ' 的寵物檔案');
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
  const intro = location ? (en ? 'A finder chose to share their phone’s location with you.' : '發現者選擇將手機當時的位置分享給你。') :
    (en ? 'Someone opened the public pet profile. No location was shared with this alert.' : '有人打開了公開寵物檔案。這封提醒未附位置。');
  const when = (location ? (en?'Location time: ':'定位時間：') : (en?'Opened: ':'開啟時間：')) + formatTime(time,body.zone,en);
  const lines = [intro,when,...(location?[detail]:[])];
  const label = en ? 'Open in Google Maps' : '在 Google 地圖查看';
  const html = '<div style="font-family:Arial,sans-serif;line-height:1.6;color:#20332b">' +
    '<b>8TSUN8</b><h2>' + escape(subject.replace('[8TSUN8] ','')) + '</h2>' +
    lines.map(line=>'<p>'+escape(line)+'</p>').join('') + (map?'<p><a href="'+escape(map)+'">'+label+'</a></p>':'')+'</div>';
  return {subject, text:[...lines,...(map?[map]:[])].join('\n'), html};
}

async function resolveOwner(sql,slug,preview) {
  if (preview) return slug===demoSlug ? {email:GMAIL_ADDRESS,pet:'Lucky',lang:'zh-Hant'} : null;
  const [owner] = await sql`select * from tsun_scan.owner_for(${slug})`;
  if (owner && !owner.email && owner.provider) {
    const {loadPaidProduction} = require('./paid-production-assets');
    const order = await loadPaidProduction(owner.provider,owner.order_id);
    owner.email = order.delivery?.customerEmail;
    if (order.language === 'en' || order.language === 'zh-Hant') owner.lang = order.language;
  }
  return validAddress(owner?.email) ? owner : null;
}

async function deliver(sql, visit, slug, kind, capture) {
  const [row] = await sql`with candidate as (
    select e.visit,e.slug,e.kind from tsun_scan.events e
    where not e.delivered and e.next_attempt<=now() and e.created_at>now()-interval '2 days'
      and (${visit}::uuid is null or (e.visit=${visit} and e.slug=${slug} and e.kind=${kind}))
      and (e.kind='open' or exists(select from tsun_scan.events o where o.visit=e.visit and o.slug=e.slug and o.kind='open' and o.delivered))
    order by e.created_at limit 1 for update skip locked
  ) update tsun_scan.events e set lease=gen_random_uuid(),attempts=attempts+1,next_attempt=now()+interval '2 minutes'
    from candidate c where (e.visit,e.slug,e.kind)=(c.visit,c.slug,c.kind) returning e.*`;
  if (!row) return null;
  const sent = capture || (await sendGmail({...row.mail,to:[row.recipient]},'8tsun8-scan-'+row.visit+'-'+row.slug+'-'+row.kind)).sent;
  if (sent) {
    await sql`update tsun_scan.events set delivered=true,lease=null,mail=null,recipient=null
      where visit=${row.visit} and slug=${row.slug} and kind=${row.kind} and lease=${row.lease}`;
  } else {
    await sql`update tsun_scan.events set lease=null,next_attempt=now()+interval '10 seconds' * least(attempts,30)
      where visit=${row.visit} and slug=${row.slug} and kind=${row.kind} and lease=${row.lease}`;
  }
  return {sent, sample:capture?{subject:row.mail.subject,text:row.mail.text}:undefined};
}

async function retryPending() {
  if (process.env.VERCEL_ENV!=='production') return;
  const sql=postgres(process.env.PROFILE_SCAN_DATABASE_URL || process.env.PRODUCTION_QUEUE_DATABASE_URL);
  await sql`delete from tsun_scan.events where created_at<now()-interval '2 days'`;
  for (let n=0;n<5;n++) if (!await deliver(sql,null,null,null,false)) break;
}

async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if (req.method!=='POST') return res.status(405).json({error:'post_required'});
  const preview = process.env.VERCEL_ENV==='preview';
  if (!preview && process.env.VERCEL_ENV!=='production') return res.status(404).json({});
  if (req.headers.origin!=='https://'+req.headers.host || !/^application\/json\b/i.test(req.headers['content-type']||''))
    return res.status(403).json({error:'same_origin_required'});
  const body = req.body || {}, {visit,slug,kind} = body;
  if (!uuid.test(visit) || !/^[A-F\d]{12}$/.test(slug) || !['open','location'].includes(kind))
    return res.status(422).json({error:'invalid_request'});
  try {
    const sql = postgres(process.env.PROFILE_SCAN_DATABASE_URL || (!preview && process.env.PRODUCTION_QUEUE_DATABASE_URL));
    const owner = await resolveOwner(sql,slug,preview);
    if (!owner) return res.json({available:false});
    const mail = makeMessage(owner,body,Date.now());
    const [row] = await sql`select tsun_scan.record(${visit},${slug},${kind},${owner.email},${JSON.stringify(mail)}::jsonb) as ok`;
    if (!row.ok) return res.status(429).json({error:'try_later'});
    const capture = preview;
    const result = await deliver(sql,visit,slug,kind,capture);
    const [receipt] = await sql`select delivered from tsun_scan.events where visit=${visit} and slug=${slug} and kind=${kind}`;
    return res.status(receipt?.delivered?200:202).json({available:true,delivered:!!receipt?.delivered,capture,sample:result?.sample});
  } catch (e) {
    if (!e.status) {
      const detail=/tenant or user not found/i.test(e.message)?'unknown_pooler_account':String(e.code||'unavailable').slice(0,32);
      console.error('[profile scan]',detail);
    }
    return res.status(e.status||503).json({error:e.status?e.message:'temporarily_unavailable'});
  }
}

module.exports={handler, retryPending, makeMessage};
