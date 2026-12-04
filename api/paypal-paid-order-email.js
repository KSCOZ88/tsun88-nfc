const {publishPaidReview} = require('../server/order-review');
const {waitUntil}=require('@vercel/functions');
const p=require('../server/paypal-orders');
const {submitNotification}=require('../server/order-notifications');
const STAGES=new Set(['payment_received','order_completed','in_production','shipped']);
module.exports=async(req,res)=>{
  if(!p.post(req,res))return;
  try{
    const body=p.bodyOf(req),stage=String(body.type||'');
    if(!STAGES.has(stage))return res.status(422).json({error:'通知类型不正确'});
    const order=body.order||{},id=String(order.id||'');
    const {row,sql}=await p.verifiedPaid(id,String(body.paypalOrderId||''),String(body.orderToken||''),order);
    const mailOrder={...order,customerEmail:row.email,payMethod:'PayPal',paymentStatus:'paid',paymentTransactionId:row.capture_id,paidAmountCents:row.amount_cents};
    const result=await submitNotification({provider:'paypal',paymentId:row.paypal_order_id,stage,order:mailOrder,
      previews:body.previews||[],attachments:body.attachments||[],action:body.action,sql});
    // Review storage is optional. Notification delivery has already been saved
    // independently, including all customer previews and production files.
    if(stage==='order_completed'&&body.action!=='status'&&body.previews?.length){
      waitUntil(publishPaidReview('paypal',mailOrder,body.previews).catch(()=>console.error('[PayPal review] saved notification is independent of review storage')));
    }
    return res.status(200).json(result);
  }catch(err){p.error(res,err);}
};
