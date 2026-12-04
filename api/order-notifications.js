'use strict';
const {timingSafeEqual}=require('node:crypto');
const {retryPending}=require('../server/order-notifications');

// An optional protected worker endpoint; existing provider cron handlers may
// call retryPending directly without adding another platform cron schedule.
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
 const secret=process.env.CRON_SECRET||'';
 if(process.env.VERCEL_ENV!=='production'||!secret)return res.status(503).json({error:'Notification worker is unavailable'});
 const expected=Buffer.from('Bearer '+secret),actual=Buffer.from(String(req.headers.authorization||''));
 if(expected.length!==actual.length||!timingSafeEqual(expected,actual))return res.status(401).json({error:'Unauthorized'});
 try{
  const results=await retryPending({limit:2});
  return res.status(200).json({processed:results.length,pending:results.filter(result=>result.pending).length});
 }catch(error){
  console.error('[Order notification worker] retry failed',{status:Number(error?.status)||500});
  return res.status(503).json({error:'Notification retry is temporarily unavailable'});
 }
};
