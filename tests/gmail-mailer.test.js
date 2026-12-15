'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const nodemailer=require('nodemailer');

test('outgoing mail renders 8TSUN8 PET TAG as the sender without changing the Gmail address or recipient',async(t)=>{
  // Render the actual MIME message in memory. No SMTP connection is opened.
  const preview=nodemailer.createTransport({streamTransport:true,buffer:true,newline:'unix'});
  const modulePath=require.resolve('../server/gmail-mailer');
  const previousPassword=process.env.SMTP_APP_PASSWORD;
  process.env.SMTP_APP_PASSWORD='local-preview-only';
  delete require.cache[modulePath];
  t.after(()=>{
    if(previousPassword===undefined)delete process.env.SMTP_APP_PASSWORD;
    else process.env.SMTP_APP_PASSWORD=previousPassword;
    delete require.cache[modulePath];
  });
  let rendered;
  t.mock.method(nodemailer,'createTransport',()=>({sendMail:async(mail)=>{
    rendered=await preview.sendMail(mail);
    return {accepted:rendered.envelope.to,messageId:rendered.messageId};
  }}));

  const {sendGmail}=require('../server/gmail-mailer');
  const result=await sendGmail({
    // Legacy caller metadata must not override the common customer sender name.
    from:'尊八八 TSUN88 <tsunlab888@gmail.com>',
    to:['owner@example.test'],subject:'Location shared',text:'Local preview'
  },'sender-preview');

  assert.equal(result.sent,true);
  assert.deepEqual(rendered.envelope,{from:'tsunlab888@gmail.com',to:['owner@example.test']});
  const header=rendered.message.toString('utf8').split('\n\n')[0];
  assert.match(header,/^From: 8TSUN8 PET TAG <tsunlab888@gmail\.com>$/m);
  assert.match(header,/^Reply-To: tsunlab888@gmail\.com$/m);
  assert.match(header,/^To: owner@example\.test$/m);
});
