(()=>{
 'use strict';
 const methods={inline_card:['信用卡／扣賬卡','Card'],card:['銀行卡','Card'],stripe:['Stripe','Stripe'],express_card:['Apple / Google Pay','Apple / Google Pay'],paypal:['PayPal','PayPal'],alipayhk:['AlipayHK','AlipayHK'],alipaycn:['支付寶','Alipay'],fps:['轉數快','FPS'],wechatpay:['微信支付','WeChat Pay'],unionpay:['銀聯','UnionPay'],payment_link:['Airwallex 連結','Airwallex link']};
 const names={direct:['直接或未識別','Direct / unknown'],other:['其他','Other'],instagram:['Instagram','Instagram'],whatsapp:['WhatsApp','WhatsApp'],facebook:['Facebook','Facebook'],google:['Google','Google'],wechat:['微信','WeChat'],tiktok:['TikTok','TikTok']};
 const steps=[['到訪網站','Visit'],['開始設計','Start design'],['選擇頭像','Portrait'],['選擇配色','Colours'],['背面及電話','Back & phone'],['預覽狗牌','Review tag'],['NFC 檔案','NFC profile'],['進入結帳','Checkout'],['已付款','Paid']];
 const pct=(n,d)=>d?(100*n/d).toFixed(1).replace(/\.0$/,'')+'%':'—';
 const fmt=n=>n.toLocaleString('en-US');
 const cash=n=>'HK$'+(n/100).toLocaleString('en-US',{maximumFractionDigits:2});
 function mount(host,load,initial='7',demo=false){
  let period=initial,serial=0;
  host.className='shop-report';host.translate=false;
  const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
  async function update(){
   const lang=document.documentElement.lang.startsWith('zh')?0:1;
   const t=(zh,en)=>lang?en:zh;
   const ticket=++serial;
   const row=el('div','sr-head'),intro=el('div');
   intro.append(el('span','sr-label',demo?t('預覽 · 全部為示例數據','PREVIEW · SAMPLE DATA ONLY'):'8TSUN8   /   ONLINE'),el('h2','',t('網店轉化分析','Store performance')));
   const filter=el('select');filter.setAttribute('aria-label',t('分析時段','Reporting period'));
   for(const [k,z,e] of [['1','今日','Today'],['7','近 7 天','Last 7 days'],['30','近 30 天','Last 30 days'],['month','本月','This month'],['90','近 90 天','Last 90 days']])filter.add(new Option(t(z,e),k,false,k===period));
   filter.onchange=()=>{period=filter.value;update()};
   row.append(intro,filter);
   const body=el('div','sr-body',t('正在載入…','Loading…'));body.setAttribute('aria-live','polite');
   host.replaceChildren(row,body);
   let data;
   try{data=await load(period);if(!data.stages)throw Error();}
   catch{
    const retry=el('button','',t('重新載入','Retry'));retry.onclick=update;
    body.replaceChildren(t('暫未能載入網店分析。','Store analytics unavailable. '),retry);return;
   }
   if(ticket!==serial||!host.isConnected)return;
   const {stages:s,channels,methods:pay,amount,paid,from,to,daily}=data;
   body.replaceChildren(el('div','sr-date',from+' — '+to+t('　香港時間 · 僅計網店',' · HKT · Online only')));
   const stats=el('div','sr-stats');
   for(const [label,value] of [[t('訪問次數','Visits'),fmt(s[0])],[t('訪問轉化率','Conversion'),pct(s[8],s[0])],[t('已付款訂單','Paid orders'),fmt(paid)],[t('線上收款','Payments'),cash(amount)]]){
    const box=el('div');box.append(el('span','',label),el('strong','',value));stats.append(box);
   }
   body.append(stats);
   const ig=el('section','sr-panel ig-performance'),top=el('div','sr-head');
   top.append(el('h3','',t('Instagram 廣告','Instagram ads')),el('span','ig-badge',demo?t('示例數據','Sample data'):t('已標記連結','Tagged links')));
   ig.append(top);
   const ads=data.ads||[];
   const list=el('div','ig-list');
   const line=(values,cls='')=>{
    const r=el('div','ig-line '+cls);
    values.forEach((v,i)=>r.append(typeof v==='string'?el(i?'b':'span','',v):v));
    list.append(r);
   };
   function renderAds(){
    list.replaceChildren();
    line([t('廣告','Ad'),t('訪客人數','Visitors'),t('開始定制','Started'),t('成交訂單','Paid orders')],'ig-columns');
    const max=Math.max(1,...ads.map(x=>x.orders));
    for(const ad of ads){
     const name=el('div','ig-name');
     name.append(el('b','',ad.label||ad.code));
     if(ad.label)name.append(el('small','',ad.code));
     const meter=el('div','ig-meter'),fill=el('div');
     fill.style.width=(ad.orders/max*100)+'%';meter.append(fill);
     const count=el('div','ig-orders');count.append(el('b','',fmt(ad.orders)),meter);
     line([name,fmt(ad.visitors),fmt(ad.starts),count]);
    }
   }
   if(ads.length){renderAds();ig.append(list)}
   else ig.append(el('p','sr-muted',t('所選時段未有已標記廣告的訪問。可在下方建立專屬連結。','No tagged visits in this period. Create a link below.')));
   ig.append(el('p','sr-muted',t('每則廣告按瀏覽器去重。成交只計已付款的網店訂單。','Visitors and starts are unique per browser per ad. Only paid online orders count.')));
   const links=el('details'),summary=el('summary','',t('建立廣告追蹤連結','Create a tracking link'));
   const label=el('label','',t('每則廣告用不同代碼，例如 lucky-01','Use a different code for each ad, e.g. lucky-01'));
   const code=el('input');code.maxLength=64;code.placeholder='lucky-01';code.autocapitalize='none';code.spellcheck=false;label.append(code);
   const output=el('input');output.readOnly=true;output.setAttribute('aria-label',t('廣告連結','Ad link'));
   const copy=el('button','',t('複製連結','Copy link'));copy.type='button';
   const note=el('p','sr-muted');note.setAttribute('role','status');
   function generate(){
    const id=code.value.trim(),ok=/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(id);
    output.hidden=copy.hidden=!ok;
    output.value=ok?'https://www.8tsun8.com/?utm_source=instagram&utm_medium=paid_social&utm_content='+id:'';
    note.textContent=!id?'':!ok?t('請以英文字母或數字開頭，只可使用英文、數字、短橫線及底線。','Start with a letter or number. Use only letters, digits, hyphens and underscores.'):
    ads.some(a=>a.code===id)?t('此代碼已在使用，重用會合併數據。','Already in use. Reusing it combines results.'):
    demo?t('預覽只示範連結格式，正式版尚未記錄廣告。','Preview only. Live ad tracking is not enabled yet.'):t('貼到 Instagram 廣告的網站網址欄。','Paste into the ad’s website URL field.');
   }
   code.oninput=generate;generate();
   copy.onclick=async()=>{try{await navigator.clipboard.writeText(output.value);note.textContent=t('已複製連結','Link copied')}catch{output.focus();output.select();note.textContent=t('請手動複製選取的網址。','Copy the selected URL manually.')}};
   links.append(summary,label,output,copy,note);
   const help=el('details');
   help.append(el('summary','',t('如何計算？','How it works')),el('p','',t('按香港時間篩選到訪及下單日期。進入定制流程即計開始。重複瀏覽同一廣告只計一人，轉換裝置、清除儲存或限制儲存可能重計。同一人可出現在多則廣告。訂單歸入首次配對結帳的訪問，付款後才計算。未標記、拒絕追蹤或未能配對的紀錄不會補算。','Both visit and order dates must be in the selected HKT period. Entering the designer counts as a start. Each browser counts once per ad. Device changes and limited or cleared storage may increase counts. Each paid order goes to its first matched checkout visit. Untagged, opted-out and unmatched activity cannot be recovered.')));
   ig.append(links,help);body.append(ig);
   const chart=el('section','sr-panel'),head=el('div','sr-head');
   head.append(el('h3','',t('每日收款','Daily payments')));
   const days=[];
   for(let d=Date.parse(from);d<=Date.parse(to);d+=86400000)days.push(new Date(d).toISOString().slice(0,10));
   const pick=el('select');pick.setAttribute('aria-label',t('查看每日金額','Daily total'));
   const bars=el('div','sr-bars'),max=Math.max(1,...Object.values(daily));
   const choose=i=>{pick.selectedIndex=i;Array.from(bars.children).forEach((bar,j)=>bar.classList.toggle('sr-current',i===j))};
   days.forEach((day,i)=>{
    const n=daily[day]||0,label=day.slice(5).replace('-','/')+'   '+cash(n);
    pick.add(new Option(label,''+i));
    const bar=el('button');bar.type='button';bar.tabIndex=-1;bar.title=label;bar.setAttribute('aria-label',label);
    const ink=el('span');ink.style.height=n?Math.max(3,n/max*100)+'%':'1px';bar.append(ink);
    bar.onclick=()=>choose(i);bars.append(bar);
   });
   choose(days.length-1);pick.onchange=()=>choose(pick.selectedIndex);head.append(pick);
   const axis=el('div','sr-head sr-date');axis.append(el('span','',from.slice(5)),el('span','',days.length>1?to.slice(5):''));
   chart.append(head,bars,axis);body.append(chart);
   const grid=el('div','sr-grid'),flow=el('section','sr-panel'),side=el('div','sr-side');
   flow.append(el('h3','',t('購買流程','Purchase journey')));
   let loss=0,at=0;
   s.forEach((count,i)=>{if(i&&s[i-1]-count>loss){loss=s[i-1]-count;at=i}});
   if(loss)flow.append(el('p','sr-hint',t('流失最多','Largest drop')+'　'+steps[at-1][lang]+' → '+steps[at][lang]+'  −'+fmt(loss)));
   else if(!s[0])flow.append(el('p','sr-hint',t('此時段未有訪問紀錄。開始記錄前的訪問無法追溯。','No visits recorded. Earlier visits cannot be reconstructed.')));
   const hdr=el('div','sr-step sr-muted');
   for(const x of [t('到達步驟','Step'),t('次數','Visits'),t('較上步流失','Lost')])hdr.append(el('span','',x));flow.append(hdr);
   s.forEach((count,i)=>{
    const line=el('div','sr-step'),name=el('span','',steps[i][lang]),track=el('div','sr-track'),fill=el('div');
    fill.style.width=(s[0]?count/s[0]*100:0)+'%';track.append(fill);
    line.append(name,el('b','',fmt(count)),el('span',i===at&&loss?'sr-loss':'sr-muted',i&&s[i-1]>count?'−'+fmt(s[i-1]-count):'—'),track);
    flow.append(line);
   });
   function table(title,labels,rows){
    const card=el('section','sr-panel');card.append(el('h3','',title));
    if(!rows.length){card.append(el('p','sr-muted',t('此時段未有紀錄','No records in this period')));return card}
    const tab=el('table');
    for(const [i,values] of [labels,...rows].entries()){
     const tr=el('tr');
     values.forEach(v=>tr.append(el(i?'td':'th','',v)));tab.append(tr);
    }
    card.append(tab);return card;
   }
   side.append(table(t('訪客從哪裡來','Traffic sources'),[t('來源','Source'),t('訪問','Visits'),t('已付款','Paid'),t('轉化率','Rate')],
    Object.entries(channels).sort((a,b)=>b[1].visits-a[1].visits).map(([k,v])=>[names[k]?.[lang]||k,fmt(v.visits),fmt(v.paid),pct(v.paid,v.visits)])));
   const payments=table(t('付款完成率','Payment completion'),[t('渠道','Method'),t('訂單','Orders'),t('已付','Paid'),t('完成率','Rate')],
    Object.entries(pay).sort((a,b)=>b[1].total-a[1].total).map(([k,v])=>[methods[k]?.[lang]||k,fmt(v.total),fmt(v.paid),pct(v.paid,v.total)]));
   payments.append(el('p','sr-muted',t('已付款 ÷（已付款＋待付款）。每張訂單只計一次，待付款不代表失敗。','Paid ÷ (paid + pending). Each order counts once. Pending does not mean failed.')));
   side.append(payments);grid.append(flow,side);body.append(grid);
   const info=el('details');info.append(el('summary','',t('數字怎樣計算？','How are these figures calculated?')),el('p','',t('訪問按分頁計算，相隔 30 分鐘後再次進入會另計。以首次來源和到達的最遠步驟計算，恢復草稿會包括之前步驟。流失是尚未進入下一步的次數。轉化率只計成功配對已付款訂單的訪問。收款及付款渠道按香港下單日期計，包含未能配對訪問的網上訂單，不含測試及線下訂單。','Visits use a browser tab and a 30-minute inactivity window. We use first source and furthest step, including earlier steps on resumed drafts. Lost means not yet at the next step. Conversion counts visits matched to verified payments. Payments use the Hong Kong order date and include unmatched online orders. Offline and test orders are excluded.')));
   body.append(info);
  }
  update();return update;
 }
 window.shopInsights=mount;
})();
