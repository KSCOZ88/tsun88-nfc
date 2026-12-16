// Called only after a payment provider has confirmed the payment. The URL is
// navigation state. Neither it nor the preview can authorize an order.
function paidIdentity(order){
  if(!order?.id || order.paymentStatus!=='paid' || order.isDemo)return '';
  const providers={
    Stripe:[order.stripeSessionId,order.stripeOrderToken],
    Airwallex:[order.airwallexSessionId,order.airwallexOrderToken],
    PayPal:[order.paypalOrderId,order.paypalOrderToken]
  };
  const [id,token]=providers[order.payMethod]||[];
  return id && token ? [order.id,order.payMethod,id].join('/') : '';
}

function orderAccepted(order){
  return !!order.cloudProfile?.publicUrl && !order.profileNeedsReplacement &&
    (order.completionMailQueued || ['sent','queued'].includes(order.completionMailState));
}

function restorePaidProgress(order,saved){
  const key=paidIdentity(order);
  if(!key || key!==paidIdentity(saved) || !saved.cloudProfile?.publicUrl ||
      saved.profileNeedsReplacement || order.profileNeedsReplacement || orderAccepted(order))return;
  if(order.cloudProfile?.publicUrl && order.cloudProfile.publicUrl!==saved.cloudProfile.publicUrl)return;
  if(order.cloudProfile?.publicUrl && !orderAccepted(saved))return;
  for(const field of ['cloudProfile','nfcStatus','completionMailQueued','completionMailState','productionStatus','customerEmailStatus']){
    if(field in saved)order[field]=saved[field];
  }
}

function paidOrderFlow(services){
  const inFlight=new Map();
  async function finish(order,key){
    // Another return tab may already have created the profile or submitted the artwork.
    restorePaidProgress(order,services.lookup(order));
    if(!orderAccepted(order)){
      if(!services.ready(order)){services.missing(order);return;}
      if(!order.cloudProfile?.publicUrl){
        const profile=await services.createProfile(order);
        if(!profile?.publicUrl)throw Error('No pet profile');
        order.cloudProfile=profile;
        order.nfcStatus='已生成';
        services.save(order);
      }
      // The server validates the order token and persists the production job
      // before acknowledging it. Email delivery can continue after this point.
      const result=await services.submit(order);
      if(!result || result.ok===false || result.demo ||
        !(result.queued || result.pending || result.complete || (result.customerSent && result.merchantSent))){
        throw Error('Order submission not acknowledged');
      }
      order.completionMailQueued=true;
      order.completionMailState=result.complete || (result.customerSent && result.merchantSent)?'sent':'queued';
    }
    order.status='资料已完善';
    services.save(order);
    services.show('done',order);
  }
  return function complete(order){
    const key=paidIdentity(order);
    if(!key || order.profileNeedsReplacement)return;
    if(inFlight.has(key))return inFlight.get(key);
    services.show(orderAccepted(order)?'done':'working',order);
    const task=Promise.resolve().then(()=>services.lock(key,()=>finish(order,key)))
      .catch(()=>services.show('retry',order))
      .finally(()=>inFlight.delete(key));
    inFlight.set(key,task);
    return task;
  };
}

function renderPaidReceipt(root,mode,order,copy){
  root.dataset.receiptState=mode;
  const find=name=>root.querySelector('[data-receipt-'+name+']');
  const set=(name,zh,en)=>{find(name).textContent=copy(zh,en);};
  const done=mode==='done',retry=mode==='retry';
  find('name').textContent=order.petName;
  find('id').textContent=order.id;
  set('label','訂單編號','Order number');
  if(done){
    set('title','訂單已確認','Order confirmed');
    set('note','我們已收到付款，會按你的設計製作狗牌。確認電郵會附上 NFC 檔案連結。',
      'Payment received. We’ll make your tag as designed and email you a link to the NFC profile.');
    set('view','查看 NFC 檔案','View NFC profile');
    find('view').href=order.cloudProfile.publicUrl;
    globalThis.TsunProfileUrl?.bindOwnerView?.(find('view'));
    set('edit','修改寵物資料','Edit pet details');
    set('copy','複製連結','Copy link');
    set('another','為另一隻毛孩訂製','Customise a tag for another pet');
    find('another').href='/?design=pet-tag&newOrder=1&lang='+copy('zh-Hant','en');
    set('home','返回首頁','Back to home');
  }else if(retry){
    set('title','已付款，訂單尚待確認','Payment received');
    set('note','我們暫時未能確認訂單。請重試提交，毋須再次付款。',
      'We couldn’t confirm your order yet. Retry the submission. You won’t be charged again.');
    set('retry','重試提交','Retry submission');
  }else{
    set('title','付款成功','Payment received');
    set('note','正在為你確認訂單，請稍候並保持此頁開啟。','We’re confirming your order. Please keep this page open.');
  }
  find('actions').hidden=!done;
  find('retry').hidden=!retry;
  find('home').hidden=!done;
  root.hidden=false;
}
