const {requireCurrentOffer}=require('../server/order-shipping');
const p=require('../server/stripe-orders');
module.exports=async function(req,res){if(req.query?.action==='resumeCheckout')return require('../server/checkout-resume-endpoint')(req,res);p.cors(req,res);if(req.method==='OPTIONS')return res.status(204).end();if(req.method==='GET'&&req.query?.action==='walletConfig')return res.status(200).json(p.walletConfig());if(req.method==='GET'&&process.env.VERCEL_ENV==='preview'){console.info('[Stripe checkout] preview diagnostics',{keyState:p.keyState(),env:'preview'});return res.status(200).json({mode:'preview',paymentsEnabled:false});}if(req.method!=='POST')return res.status(405).json({error:'仅支持 POST 请求'});try{const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};if(body.action==='retireStripeSession'){
 p.assertCheckoutEnvironment();
 const outcome=await require('../server/stripe-order-store').expireForAlternateProvider(body.order||{},String(body.sessionId||''));
 return res.status(200).json(outcome);
}
p.assertCheckoutEnvironment();
await requireCurrentOffer(body.order,order=>p.pricing(order).totalCents,require('../server/stripe-order-store').db);
const result=await p.createSession({origin:req.headers.origin,switchPaymentMethod:body.switchPaymentMethod===true},body.order||{},body.previews||[],body.locale,body.paymentMethod||'card');return res.status(200).json(result);}catch(error){return res.status(Number(error.status)||500).json({error:error.message||'创建 Stripe 付款失败',...(error.code?{code:error.code}:{})});}};
