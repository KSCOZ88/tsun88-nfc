'use strict';

const qrcode=require('qrcode-generator');
const {PNG}=require('pngjs');
const {parseBody,handleError,method,summary}=require('./airwallex-checkout');
const {requireCurrentOffer}=require('./order-shipping');
const {db}=require('./airwallex-order-store');
const {prepare,cancel,supportsQr}=require('./airwallex-fps');

function asPng(code){
 const scale=5,quiet=4,modules=code.getModuleCount();
 const size=(modules+2*quiet)*scale;
 const image=new PNG({width:size,height:size});
 image.data.fill(255);
 for(let y=0;y<modules;y++)for(let x=0;x<modules;x++){
  if(!code.isDark(y,x))continue;
  for(let row=0;row<scale;row++)for(let col=0;col<scale;col++){
   const i=4*((y*scale+quiet*scale+row)*size+x*scale+quiet*scale+col);
   image.data[i]=image.data[i+1]=image.data[i+2]=0;
  }
 }
 return 'data:image/png;base64,'+PNG.sync.write(image).toString('base64');
}

function enabled(type){
 return process.env.VERCEL_ENV==='production'&&
  process.env.AIRWALLEX_PAYMENT_LINKS_ENABLED==='true'&&
  supportsQr(type)&&process.env['AIRWALLEX_DIRECT_'+type.toUpperCase()+'_ENABLED']!=='false';
}

module.exports=async function(req,res){
 res.setHeader('Cache-Control','private, no-store');
 const type=req.query?.paymentMethod??'fps';
 if(req.method==='GET')return res.status(200).json({enabled:enabled(type),
  ...(type==='wechatpay'?{mobileWebEnabled:enabled(type)&&process.env.AIRWALLEX_WECHAT_H5_ENABLED==='true'}:{})});
 if(method(req,res))return;
 if(req.headers.origin!=='https://www.8tsun8.com'&&req.headers.origin!=='https://8tsun8.com'){
  return res.status(403).json({error:'Open the 8TSUN8 checkout to pay.'});
 }
 try{
  const {order,action,mobileOs,paymentContext}=parseBody(req);
  if(action==='cancel'&&process.env.VERCEL_ENV==='production')return res.status(200).json(await cancel(order,type));
  if(!enabled(type))return res.status(403).json({error:'Direct QR payment is unavailable.'});
  await requireCurrentOffer(order,value=>summary(value).totalCents,db);
  const {text,...result}=await prepare(order,type,mobileOs,paymentContext);
  if(text){
   const code=qrcode(0,'M');
   code.addData(text);
   code.make();
   result.qrImage=['ios','android'].includes(mobileOs)?asPng(code):code.createDataURL(5,20);
  }
  return res.status(200).json(result);
 }catch(error){return handleError(res,error);}
};
