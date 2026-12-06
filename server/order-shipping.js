'use strict';

const {createHash}=require('node:crypto');
const rates=require('./shipping-rates.json');

function checkoutShipping(order) {
  if (order?.pricingVersion !== rates.pricingVersion) return null;
  const destination=order.shippingDestination;
  const rate=Object.hasOwn(rates.destinations,destination)?rates.destinations[destination]:null;
  if (!rate || !Number.isSafeInteger(rate.cents)) {
    throw Object.assign(new Error('此地址暫未提供網上配送報價。'),{status:422});
  }
  const readField=(key,limit)=>{
    const value=typeof order[key]==='string'?order[key].trim():'';
    if (value.length>limit) throw Object.assign(new Error('配送資料過長。'),{status:422});
    return value;
  };
  const name=readField('shipName',120),phone=readField('shipPhone',40);
  const street=readField('shippingStreet',280),city=readField('shippingCity',100);
  const region=readField('shippingRegion',100),postal=readField('shippingPostalCode',24);
  const requiresRegion=['US','CA','AU'].includes(destination);
  const structured=destination!=='HK';
  if (!name || phone.replace(/\D/g,'').length<7 || street.length<8 ||
      (structured&&(!city||!postal)) || (requiresRegion&&!region)) {
    throw Object.assign(new Error('請先確認完整的配送地址及聯絡資料。'),{status:422});
  }
  const address=[street,[city,region,postal].filter(Boolean).join(', '),rate.en].filter(Boolean).join('\n');
  if (order.shipAddress!==address) throw Object.assign(new Error('請重新確認配送地址。'),{status:422});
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
