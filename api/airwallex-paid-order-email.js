const {publishPaidReview} = require('../server/order-review');
const {waitUntil}=require('@vercel/functions');
const {configuration,parseBody,summary,verifyToken,handleError,method}=require('../server/airwallex-checkout');
const {verify}=require('../server/airwallex-payment-verification');
const {submitNotification}=require('../server/order-notifications');
module.exports=async function(req,res){
 if(method(req,res))return;
 try{
   if(process.env.AIRWALLEX_PAYMENT_LINKS_ENABLED!=='true')return res.status(503).json({error:'Airwallex Payment Links are not enabled for this environment yet'});
   const body=parseBody(req);
   if(!['payment_received','order_completed','in_production','shipped'].includes(body.type))return res.status(422).json({error:'邮件状态无效'});
   if(body.retryMerchant===true)return res.status(403).json({error:'商家補發需登入商家後台'});
   const order=body.order||{},id=String(body.sessionId||body.paymentLinkId||'');
   const confirmed=await verify(id,order);
   const config=configuration(),s=summary(order);
   if(!verifyToken(config,String(body.orderToken||''),id,s))return res.status(401).json({error:'付款认证信息无效'});
   order.paymentStatus='paid';order.payMethod='Airwallex';order.paymentTransactionId=confirmed.paymentIntentId;order.paidAmountCents=s.totalCents;
   if(config.mode==='sandbox')return res.status(200).json({demo:true,customerSent:false,merchantSent:false});
   const result=await submitNotification({provider:'airwallex',paymentId:id,stage:body.type,order,
    previews:body.previews||[],attachments:body.attachments||[],action:body.action});
   if(body.type==='order_completed'&&body.action!=='status'&&body.previews?.length){
    waitUntil(publishPaidReview('airwallex',order,body.previews).catch(()=>console.error('[Airwallex review] saved notification is independent of review storage')));
   }
   return res.status(200).json(result);
 }catch(error){return handleError(res,error);}
};
