'use strict';
const {createHash} = require('node:crypto');
const {postgres} = require('./postgres');
const {configuration,isSignedIn} = require('./merchant-preview');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function fail(status, message) { throw Object.assign(new Error(message), {status}); }

async function summary(sql, visitor) {
  const [row] = await sql`select count(*)::int as total,
    coalesce(bool_or(visitor=${visitor}),false) as liked from storefront_feedback.likes where active`;
  return row;
}

async function history(sql, visitor, merchant, before) {
  if (before && !/^\d{1,18}$/.test(before)) fail(400,'invalid_cursor');
  const rows = await sql`select id::text, kind, created, name, message, photo<>'' as has_photo
    from storefront_feedback.activity where (${merchant}::boolean or visitor=${visitor})
      and id < ${before || '9223372036854775807'}::bigint order by activity.id desc limit 21`;
  return {items:rows.slice(0,20),next:rows.length>20?rows[19].id:null};
}

async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  try {
    const config=configuration(), sql=postgres(config.connection);
    const credential=req.headers['x-feedback-visitor'];
    const visitor=uuid.test(credential || '')?createHash('sha256').update(credential).digest('hex'):null;
    const merchant=req.query.merchant==='1';
    if(merchant && !isSignedIn(req.headers.cookie,config)) fail(401,'sign_in_required');
    if(req.method==='GET') {
      if(req.query.photo) {
        if(!/^\d{1,18}$/.test(req.query.photo)) fail(400,'invalid_photo');
        const [row]=await sql`select photo from storefront_feedback.activity where id=${req.query.photo} and photo<>'' and (${merchant}::boolean or visitor=${visitor})`;
        if(!row) fail(404,'missing');
        return res.json({photo:row.photo});
      }
      if(merchant) {
        const [stats]=await sql`select count(*)::int as total, count(*) filter(where changed_at>=
          (date_trunc('day',now() at time zone 'Asia/Hong_Kong') at time zone 'Asia/Hong_Kong'))::int as today
          from storefront_feedback.likes where active`;
        return res.json({...stats,...await history(sql,null,true,req.query.before)});
      }
      if(req.query.history==='1' && !visitor) fail(401,'visitor_required');
      return res.json({...await summary(sql,visitor),...(req.query.history==='1'?await history(sql,visitor,false,req.query.before):{})});
    }
    if(req.method!=='POST') fail(405,'method_not_allowed');
    if(!visitor || !req.headers.origin || req.headers.origin!=='https://'+req.headers.host) fail(403,'origin_or_visitor');
    const {action,liked,id,name='',message='',photo=''}=req.body || {};
    if(action==='like' && typeof liked==='boolean') {
      await sql`with changed as (
        insert into storefront_feedback.likes as l(visitor,active)
        select ${visitor}::text, ${liked}::boolean where ${liked} or exists(select from storefront_feedback.likes where visitor=${visitor})
        on conflict(visitor) do update set active=excluded.active, changed_at=now() where l.active<>excluded.active
        returning visitor,active
      ) insert into storefront_feedback.activity(visitor,kind)
        select visitor,case when active then 'like' else 'unlike' end from changed`;
    } else if(action==='note') {
      if(!uuid.test(id || '') || typeof name!=='string' || name.length>30 || typeof message!=='string' || message.length>280 ||
         typeof photo!=='string' || photo.length>1500000 || (photo && !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]*={0,2}$/.test(photo)) ||
         (!photo && !message.trim())) fail(422,'invalid_note');
      await sql`insert into storefront_feedback.activity(visitor,kind,request_id,name,message,photo)
        values(${visitor},'note',${id},${name.trim()},${message.trim()},${photo}) on conflict(visitor,request_id) do nothing`;
    } else fail(422,'invalid_action');
    return res.json(await summary(sql,visitor));
  } catch(error) {
    if(!error.status) console.error('[home feedback]',error.code || 'unavailable');
    return res.status(error.status || 503).json({error:error.status?error.message:'unavailable'});
  }
}
module.exports={handler};
