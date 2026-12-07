'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {makeMessage}=require('../server/profile-scan-alerts');
const now=Date.UTC(2026,11,8,12,0,0);
const owner={pet:'Lucky',lang:'zh-Hant'};
test('profile-open alert uses local time and contains no coordinates or tracking link',()=>{
  const mail=makeMessage(owner,{kind:'open',zone:'Asia/Hong_Kong'},now);
  assert.match(mail.subject,/Lucky/);
  assert.match(mail.text,/20:00:00/);
  assert.doesNotMatch(mail.text+mail.html,/google.com|accuracy/i);
});
test('location mail includes only a fixed map URL, timestamp and reported uncertainty',()=>{
  const body={kind:'location',zone:'Asia/Hong_Kong',latitude:22.28012,longitude:114.18913,accuracy:12.4,timestamp:now};
  const mail=makeMessage(owner,body,now);
  assert.match(mail.text,/約 13 米/);
  assert.match(mail.html,/query=22.280120%2C114.189130/);
  assert.match(mail.text,/20:00:00/);
  for (const edit of [{accuracy:-2},{longitude:181},{timestamp:0},{latitude:null}]) {
    assert.throws(()=>makeMessage(owner,{...body,...edit},now));
  }
});
test('email escapes profile text and handles a missing time zone',()=>{
  const mail=makeMessage({pet:'<Lucky>\r\n',lang:'en'},{kind:'open',zone:'invalid'},now);
  assert.ok(mail.html.includes('&lt;Lucky&gt;'));assert.ok(!mail.subject.includes('\n'));
  assert.match(mail.text,/GMT\+8/);
});
