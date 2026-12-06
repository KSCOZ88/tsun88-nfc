// Compatibility route for the existing website. Store the order before creating a Payment Link.
const {createSession,reopenSession,configuration,parseBody,handleError,method,summary}=require('../server/airwallex-checkout');
const {requireCurrentOffer}=require('../server/order-shipping');
const {create}=require('../server/airwallex-payment-links');
const {begin,complete,db}=require('../server/airwallex-order-store');
const {assertPaymentProviderAvailable}=require('../server/payment-attempt-lock');
const {claimAirwallexAttempt}=require('../server/airwallex-attempt-lock');
module.exports=async function(req,res){
 if(req.query?.channel==='fps')return require('../server/airwallex-fps-endpoint')(req,res);
 if(method(req,res))return;
 try{
   if(process.env.AIRWALLEX_PAYMENT_LINKS_ENABLED!=='true')return res.status(503).json({error:'Airwallex Payment Links are not enabled for this environment yet'});
   const {order}=parseBody(req);
   await requireCurrentOffer(order,value=>summary(value).totalCents,db);
   await assertPaymentProviderAvailable(db(),{orderId:order?.id,provider:'airwallex'});
   if(req.query?.channel==='unionpay'){
     if(process.env.VERCEL_ENV!=='production'||!['https://www.8tsun8.com','https://8tsun8.com'].includes(req.headers.origin)){
       return res.status(403).json({error:'Open the 8TSUN8 checkout to pay.'});
     }
     const config=configuration(),lease=await begin(order,'unionpay');
     const existing=lease.existing;
     if(existing?.status==='paid')return res.status(200).json({id:existing.payment_link_id,kind:'unionpay',paid:true});
     await claimAirwallexAttempt(lease,'unionpay');
     const session=existing?.payment_link_id
       ? await reopenSession(config,existing.payment_link_id,lease.s)
       : await createSession(config,req,order,lease.attempt,lease.sql);
     if(!existing?.payment_link_id)await complete(lease,{paymentLinkId:session.id,url:session.url});
     return res.status(200).json({...session,kind:'unionpay',totalCents:lease.s.totalCents});
   }
   const lease=await begin(order);
   await claimAirwallexAttempt(lease,'payment_link');
   if(lease.existing){
     const x=lease.existing;
     return res.status(200).json({id:x.payment_link_id,url:x.payment_link_url,paymentLinkId:x.payment_link_id,mode:'live',totalCents:lease.s.totalCents,kind:'payment_link'});
   }
   // Keep the creating record if the provider call is interrupted. Its result
   // may be unknown; another gateway must not open a second payable checkout.
   const link=await create(order);
   // If persistence fails after Airwallex created a link, keep the creating row.
   // Do not generate a second link without reconciliation.
   await complete(lease,link);
   return res.status(200).json({id:link.paymentLinkId,url:link.url,paymentLinkId:link.paymentLinkId,mode:link.mode,totalCents:link.amountCents,kind:'payment_link'});
 }catch(error){return handleError(res,error);}
};
