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
   intro.append(el('span','sr-label',demo?t('預覽 · 尚未接入實時數據','PREVIEW · NO LIVE DATA'):'8TSUN8   /   ONLINE'),el('h2','',t('網店轉化分析','Store performance')));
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
