const p=require('../server/paypal-orders');
module.exports=async(req,res)=>{
 if(!p.post(req,res))return;
 try{
  const body=p.bodyOf(req);
  // Reuse the existing function for authenticated read/retire operations. These
  // actions never enter the create or capture paths.
  if(body.action==='status'||body.action==='retire'){
   return res.status(200).json(await p[body.action](String(body.orderId||''),String(body.paypalOrderId||''),body));
  }
  if(body.action!==undefined&&body.action!=='create')return res.status(422).json({error:'Unsupported PayPal action'});
  return res.status(200).json(await p.create(req,body.order,body.locale,{resumeOnly:body.resumeOnly===true,verifyOffer:true}));
 }catch(err){p.error(res,err);}
};
