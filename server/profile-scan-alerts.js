'use strict';

const {postgres} = require('./postgres');
const {sendGmail, GMAIL_ADDRESS} = require('./gmail-mailer');
const {makeMessage}=require('./scan-card');
const {portrait,thumbnail}=require('./scan-images');

const demoSlug = '8F88C0FFEE88';
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const fail = (status, code) => Object.assign(new Error(code), {status});
const validAddress = value => typeof value === 'string' && value.length <= 254 &&
  /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(value);

async function resolveOwner(sql,slug,preview) {
  if (preview) return slug===demoSlug ? {email:GMAIL_ADDRESS,pet:'Lucky',lang:'zh-Hant'} : null;
  const [owner] = await sql`select * from tsun_scan.owner_for(${slug})`;
  if (owner && !owner.email && owner.provider) {
    const {loadPaidProduction} = require('./paid-production-assets');
    const order = await loadPaidProduction(owner.provider,owner.order_id);
    owner.email = order.delivery?.customerEmail;
    if (order.language === 'en' || order.language === 'zh-Hant') owner.lang = order.language;
  }
  if(owner?.order_id){
    const [override]=await sql`select tsun_hub.recipient(${owner.order_id},${slug}) as address`;
    if(override?.address)owner.email=override.address;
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
    const now=Date.now();
    makeMessage(owner,body,now);
    if(!preview){
      [owner.portrait,owner.thumbnail]=await Promise.all([
        portrait(owner,slug).catch(()=>null),
        kind==='location'?thumbnail(body).catch(()=>null):null
      ]);
    }
    const mail=makeMessage(owner,body,now);
    const [row] = await sql`select tsun_scan.record(${visit},${slug},${kind},${owner.email},${JSON.stringify(mail)}::jsonb) as ok`;
    if (!row.ok) return res.status(429).json({error:'try_later'});
    const capture = preview;
    // A location email follows its visit notification. If that earlier delivery
    // failed, an explicit location retry can recover it without waiting for cron.
    // deliver() still observes the existing lease and retry backoff.
    if (kind==='location') await deliver(sql,visit,slug,'open',capture);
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

module.exports={handler, retryPending, makeMessage, resolveOwner};
