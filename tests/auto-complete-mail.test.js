'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {render}=require('../server/email-template');
const {rates}=require('../server/order-shipping');

const base={id:'TEST-RECEIPT',items:[{petName:'Lucky',designVersion:2}]};
const current={...base,pricingVersion:rates.pricingVersion,shippingDestination:'HK',
  shipName:'Alex',shipPhone:'12345678',shippingStreet:'Flat A',shipAddress:'Flat A\nHong Kong'};

for(const [language,received,automatic,confirmation,legacy,shipped] of [
  ['zh-Hant',/付款成功/,/資料齊全後，系統會自動完成訂單/,/另發一封確認電郵/,/只補上缺少的項目，毋須再次付款/,/已經寄出/],
  ['en',/Payment received/,/complete your order automatically/,/separate confirmation email/,/add only what’s missing.*don’t need to pay again/,/has shipped/]
]){
  test(language+' payment receipt explains automatic completion without asking for delivery details again',()=>{
    const mail=render({...current,language},'payment_received');
    assert.match(mail.subject,received);
    assert.doesNotMatch(mail.subject,/on its way|即將啟程|已經寄出|has shipped/i);
    for(const body of [mail.html,mail.text]){
      assert.match(body,received);
      assert.match(body,automatic);
      assert.match(body,confirmation);
      assert.doesNotMatch(body,legacy);
      assert.doesNotMatch(body,/complete the shipping|填寫送貨資料|已經寄出|has shipped/i);
    }
  });

  test(language+' incomplete legacy receipt only requests missing details if prompted',()=>{
    const mail=render({...base,language},'payment_received');
    for(const body of [mail.html,mail.text]){
      assert.match(body,legacy);
      assert.match(body,confirmation);
      assert.doesNotMatch(body,/complete the shipping|填寫送貨資料/i);
    }
  });

  test(language+' profile and tracking still arrive in their own notifications',()=>{
    const order={...current,language,cloudProfile:{publicUrl:'https://example.test/profile/lucky'},
      shippingCarrier:'Test Carrier',trackingNumber:'TEST-TRACK'};
    const completed=render(order,'order_completed');
    for(const body of [completed.html,completed.text]){
      assert.ok(body.includes(order.cloudProfile.publicUrl));
      assert.doesNotMatch(body,automatic);
    }
    const dispatch=render(order,'shipped');
    assert.match(dispatch.subject,shipped);
    assert.match(dispatch.text,/TEST-TRACK/);
  });
}
