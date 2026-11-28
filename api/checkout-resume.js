'use strict';
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('Referrer-Policy','no-referrer');
 if(req.method!=='POST')return res.status(405).json({error:'Method not allowed.'});
 if(!['https://www.8tsun8.com','https://8tsun8.com'].includes(req.headers.origin))return res.status(403).json({error:'Open the 8TSUN8 checkout to continue.'});
 try{
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
  if(JSON.stringify(body).length>1600)return res.status(413).json({error:'Invalid return request.'});
  const order=await require('../server/checkout-return').recover(body.provider,body.orderId,body.token);
  return res.status(200).json({order});
 }catch(error){
  const status=error.status||503;
  return res.status(status).json({error:status===401?'Return link unavailable. Reopen the original checkout browser.':'Unable to restore this checkout. Please try again.'});
 }
};
