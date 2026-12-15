'use strict';

const {createHash}=require('node:crypto');
const rates=require('./shipping-rates.json');

function checkoutShipping(order) {
  if (order?.pricingVersion !== rates.pricingVersion) return null;
  const english=order.language==='en'||order.locale==='en';
  const invalid=(field,zh,en,status=422)=>Object.assign(new Error(english?en:zh),{status,field});
  const destination=order.shippingDestination;
  const rate=typeof destination==='string'&&Object.hasOwn(rates.destinations,destination)?rates.destinations[destination]:null;
  if (!rate) {
    throw invalid('shippingDestination','請選擇收貨國家或地區。','Choose a delivery country or region.');
  }
  if (!Number.isSafeInteger(rate.cents)||rate.cents<0) {
    // A missing quote is a merchant configuration issue, never an address or country restriction.
    throw invalid('shippingDestination','暫時未能載入運費，請稍後重試。','Shipping could not be calculated. Please try again shortly.',503);
  }
  const readField=(key,limit)=>{
    const value=typeof order[key]==='string'?order[key].trim():'';
    if (value.length>limit) throw invalid(key,'配送資料過長，請縮短此欄內容。','This delivery field is too long. Please shorten it.');
    return value;
  };
  const name=readField('shipName',120),phone=readField('shipPhone',40);
  const street=readField('shippingStreet',280),city=readField('shippingCity',100);
  const region=readField('shippingRegion',100),postal=readField('shippingPostalCode',24);
  if (!name) throw invalid('shipName','請填寫收件人姓名。','Enter the recipient name.');
  if (phone.replace(/\D/g,'').length<7) throw invalid('shipPhone','請填寫有效的聯絡電話，包括國家或地區碼。','Enter a valid contact phone number, including the country or region code.');
  // Postal addresses can be short, especially in Chinese. Do not invent a minimum length.
  if (!street) throw invalid('shippingStreet','請填寫街道、門牌及單位等完整地址。','Enter the street address, building number and unit, if applicable.');
  if (rate.requireCity&&!city) throw invalid('shippingCity','請填寫收貨城市或地區。','Enter the delivery city or locality.');
  if (rate.requireRegion&&!region) throw invalid('shippingRegion','請填寫收貨省、州或地區。','Enter the delivery state, province or region.');
  if (rate.requirePostal&&!postal) throw invalid('shippingPostalCode','請填寫收貨郵遞區號。','Enter the delivery postal code.');
  const address=[street,[city,region,postal].filter(Boolean).join(', '),rate.en].filter(Boolean).join('\n');
  if (order.shipAddress!==address) throw invalid('shippingStreet','配送資料已變更，請重新提交付款。','Delivery details have changed. Please submit payment again.');
  const binding=createHash('sha256').update(JSON.stringify([rates.pricingVersion,destination,rate.cents,name,phone,street,city,region,postal])).digest('hex');
  const shippingAddress={name:{full_name:name},address:{country_code:destination,address_line_1:street.replace(/\s*\n\s*/g,' '),
    ...(city&&{admin_area_2:city}),...(region&&{admin_area_1:region}),...(postal&&{postal_code:postal})}};
  return {destination,shippingCents:rate.cents,shippingWarehouse:rate.warehouse,shippingBinding:binding,shippingAddress};
}

// A previous offer can only be resumed from a checkout saved before the price change.
async function requireCurrentOffer(order,legacyAmount,openDatabase){
  if (order?.pricingVersion===rates.pricingVersion || process.env.VERCEL_ENV!=='production') return;
  if (!/^[-\w]{1,100}$/.test(order?.id||'') || typeof order?.customerEmail!=='string') {
    throw Object.assign(new Error('請重新開啟商店，並確認目前的價格及配送資料。'),{status:409});
  }
  const sql=openDatabase();
  const [tables]=await sql`SELECT to_regclass('public.tsun_stripe_orders') AS stripe,
    to_regclass('public.tsun_paypal_orders') AS paypal, to_regclass('public.tsun_airwallex_orders') AS airwallex`;
  const expected=legacyAmount(order);
  const values=[order.id,order.customerEmail.trim().toLowerCase(),expected];
  for (const provider of ['stripe','paypal','airwallex']){
    if(!tables?.[provider])continue;
    const table='tsun_'+provider+'_orders';
    const [match]=await sql.query(
      "SELECT 1 FROM "+table+" WHERE merchant_order_id=$1 AND lower(email)=$2 AND amount_cents=$3 AND (order_snapshot->>'pricingVersion') IS NULL",
      values
    );
    if(match)return;
  }
  throw Object.assign(new Error('請重新開啟商店，並確認目前的價格及配送資料。'),{status:409});
}

module.exports={rates,checkoutShipping,requireCurrentOffer};
