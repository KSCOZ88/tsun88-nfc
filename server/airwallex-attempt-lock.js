'use strict';

const locks=require('./payment-attempt-lock');

// Only call this rollback before any provider create/confirm request was sent.
// A timeout cannot prove that no payable provider object exists.
async function rollbackUnstartedAttempt(lease,kind){
 if(!lease.fresh)return;
 const {sql,s,attempt}=lease;
 if(attempt>0){
  await sql`UPDATE tsun_airwallex_orders SET status='cancelled'
   WHERE merchant_order_id=${s.orderId} AND payment_kind=${kind} AND fps_attempt=${attempt}
   AND status='creating' AND payment_link_id IS NULL`;
 }else{
  await sql`DELETE FROM tsun_airwallex_orders
   WHERE merchant_order_id=${s.orderId} AND payment_kind=${kind} AND fps_attempt=${attempt}
   AND status='creating' AND payment_link_id IS NULL`;
 }
}

async function claimAirwallexAttempt(lease,kind){
 try{
  return await locks.claimPaymentAttempt(lease.sql,{
   orderId:lease.s.orderId,provider:'airwallex',attemptId:'airwallex:'+lease.attempt,
   // begin() can create a later fresh attempt only from a cancelled order row.
   replaceOwnActive:Boolean(lease.fresh&&lease.attempt>0)
  });
 }catch(error){
  await rollbackUnstartedAttempt(lease,kind);
  throw error;
 }
}

module.exports={claimAirwallexAttempt,rollbackUnstartedAttempt};
