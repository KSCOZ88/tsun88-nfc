'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {profileChangeMessage,deliverPending} = require('../server/profile-change-mail');

const event = {id:'event-1',lease:'lease-1',pet_name:'Lucky',order_id:'TS-1',
  profile_url:'https://www.8tsun8.com/p/lucky-ABCDEF012345',created_at:'2026-12-04T05:00:00Z',
  changes:{owner_phone:['1111','2222'],photo_data:[true,true],diet:['old',null]}};

test('merchant message gives old and new values and a useful photo summary', () => {
  const mail = profileChangeMessage(event);
  assert.match(mail.subject,/Lucky.*TS-1/);
  assert.match(mail.text,/主人電話：1111 → 2222/);
  assert.match(mail.text,/飲食：old → （已清空）/);
  assert.match(mail.text,/寵物照片：已更換/);
  assert.deepEqual(mail.text.split('\n').slice(0,3), [
    '請重新錄入 NFC 狗牌', '請將以下最新寵物檔案連結寫入狗牌：', event.profile_url
  ]);
  assert.doesNotMatch(mail.text,/性別|data:image/);
});

test('mail records acceptance only after sending and retries with the same message ID', async () => {
  const acknowledgements = [], ids = [];
  function sql(parts,...params) {
    if (parts.join('').includes('with candidate')) return [event];
    acknowledgements.push(params);
    return [];
  }
  for (const sent of [false,true]) {
    await deliverPending(sql,{},async (_mail,id) => { ids.push(id); return {sent}; });
  }
  assert.deepEqual(acknowledgements,[[false,event.id,event.lease],[true,event.id,event.lease]]);
  assert.deepEqual(ids,['tsun-profile-change-event-1','tsun-profile-change-event-1']);
});
