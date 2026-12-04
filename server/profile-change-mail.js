'use strict';

const labels = {
  pet_name:'寵物名字', owner_name:'主人稱呼', owner_phone:'主人電話', gender:'性別',
  neutered:'絕育狀況', breed:'品種', birth_date:'出生日期', coat_marks:'毛色與特徵',
  backup_owner_name:'備用聯絡人', backup_phone:'備用電話', location:'所在地區',
  owner_message:'主人留言', diet:'飲食', personality:'性格', clinic:'獸醫診所',
  clinic_phone:'診所電話', photo_data:'寵物照片'
};

function profileChangeMessage(row) {
  const lines = [];
  for (const [key,label] of Object.entries(labels)) {
    if (!Object.hasOwn(row.changes,key)) continue;
    const [before,after] = row.changes[key];
    if (key === 'photo_data') {
      lines.push(label + '：' + (!after ? '已移除' : before ? '已更換' : '已新增'));
    } else {
      lines.push(label + '：' + (before || '（未填寫）') + ' → ' + (after || '（已清空）'));
    }
  }
  const time = new Intl.DateTimeFormat('zh-HK', {
    timeZone:'Asia/Hong_Kong',dateStyle:'medium',timeStyle:'medium'
  }).format(new Date(row.created_at));
  return {
    subject:('[8TSUN8] 客戶已修改寵物檔案｜' + row.pet_name + '｜' + row.order_id).replace(/[\r\n]/g,' '),
    text:['請重新錄入 NFC 狗牌', '請將以下最新寵物檔案連結寫入狗牌：', row.profile_url, '',
      '訂單編號：' + row.order_id, '寵物：' + row.pet_name, '提交時間（香港）：' + time,
      '', ...lines].join('\n')
  };
}

async function deliverPending(sql, {orderId = null, limit = 1} = {}, send) {
  if (!send) {
    const {sendGmail,GMAIL_ADDRESS} = require('./gmail-mailer');
    send = (mail,id) => sendGmail({...mail,to:[process.env.MERCHANT_EMAIL || GMAIL_ADDRESS]},id);
  }
  for (let n = 0; n < limit; n++) {
    const [row] = await sql`with candidate as (
      select q.id from tsun_profile_mail.notifications q
      where q.sent_at is null and q.available_at <= now()
        and (${orderId}::text is null or q.order_id = ${orderId})
        and not exists (select 1 from tsun_profile_mail.notifications older
          where older.order_id=q.order_id and older.sent_at is null
            and (older.created_at,older.id)<(q.created_at,q.id))
      order by q.created_at,q.id limit 1 for update skip locked
    ) update tsun_profile_mail.notifications q set lease=gen_random_uuid(), attempts=attempts+1,
      available_at=now()+interval '5 minutes' from candidate where q.id=candidate.id returning q.*`;
    if (!row) return;
    let accepted = false;
    try {
      accepted = !!(await send(profileChangeMessage(row),'tsun-profile-change-' + row.id))?.sent;
    } finally {
      await sql`update tsun_profile_mail.notifications set lease=null,
        sent_at=case when ${accepted} then now() else null end,
        available_at=now() + interval '1 minute' * least(attempts * 5, 60)
        where id=${row.id} and lease=${row.lease}`;
    }
  }
}

function scheduleProfileMail(sql, orderId) {
  const {waitUntil} = require('@vercel/functions');
  waitUntil(deliverPending(sql,{orderId,limit:orderId ? 2 : 5}).catch(() => {
    console.error('[8TSUN8] Profile change mail is pending retry');
  }));
}

module.exports = {profileChangeMessage,deliverPending,scheduleProfileMail};
