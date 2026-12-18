'use strict';
(()=>{
const $=id=>document.getElementById(id),params=new URLSearchParams(location.search);
const demo=document.documentElement.hasAttribute('data-preview'),sample=demo&&params.get('sample')==='1';
let en=params.get('lang')==='en',busy=false;
const t=(z,e)=>en?e:z;
const local=()=>[{id:'Lucky',revision:'demo',status:'pending',details:{name:'Lucky',area:t('九龍公園','Kowloon Park'),seen:'15:30',note:t('牠有點膽小，請別追牠。','Please don’t chase Lucky.'),breed:t('唐狗','Mixed breed')}}];
let mock=local();
const add=(parent,tag,text,cls='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el};
const link=item=>location.origin+(sample?'/?show=lucky-alert&':'/trail.html?id='+item.id+'&')+'lang='+(en?'en':'zh-Hant');
async function api(action,item={},decision){
 if(sample){if(decision)mock[0].status=decision;return action==='igAsset'?mock[0].details:{items:mock}}
 const r=await fetch('/api/order-email?trail=1',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id:item.id,revision:item.revision,decision})});
 if(!r.ok)throw Error(String(r.status));return r.json();
}
async function poster(item){
 const details=await api('igAsset',item);
 const url=link(item),petName=details.name||t('毛孩','Pet'),pet=details,showPhone=false,poster=true;
 const photo=()=>details.photo||(demo?'/owner-face.webp':'/assets/8tsun8-icon.png');
 const __CANVAS__
 return canvas.toDataURL('image/png');
}
function show(items){
 $('items').replaceChildren();
 if(!items.length)$('msg').textContent=t('暫無申請','No requests');
 for(const item of items){
  const a=add($('items'),'article',''),data=item.details;
  const status=item.removal?'remove':item.status;
  const caption={pending:t('待審核','Pending'),approved:t('已通過 · 待手動發布','Approved · Post manually'),posted:t('已發布','Posted'),declined:t('未通過','Declined'),remove:t('請撤下原帖','Remove previous post')};
  add(a,'div',caption[status],'tag');
  add(a,'h2',data.name||'8TSUN8');
  add(a,'small','#'+item.id.slice(-8)+(item.updated?' · '+new Date(item.updated).toLocaleString(en?'en':'zh-Hant'):''));
  if(status==='remove')add(a,'p',t('主人已撤回、更新資料或找回毛孩。請先在 Instagram 手動撤下原帖。','The owner withdrew, edited the alert or found the pet. Remove the original Instagram post first.'));
  else{
   add(a,'p',[data.breed,data.area,data.seen?.replace('T',' ')].filter(Boolean).join(' · '));
   if(data.note)add(a,'p',data.note);
  }
  const actions=add(a,'div','','actions');
  const button=(txt,fn,cls)=>{const b=add(actions,'button',txt,cls);b.onclick=()=>run(fn)};
  const change=(txt,value,cls)=>button(txt,async()=>{if(confirm(txt+'?'))show((await api('igReview',item,value)).items)},cls);
  if(['pending','approved','posted'].includes(status)){
   const alert=add(actions,'a',t('查看啟事','View alert'));alert.href=link(item);alert.target='_blank';alert.rel='noopener';
   button(t('預覽海報','View poster'),async()=>{
    const src=await poster(item);
    a.querySelector('img')?.remove();
    const img=add(a,'img','');img.alt=t('尋狗海報','Lost dog poster');img.src=src;
    if(status==='approved'&&!a.querySelector('[download]')){
     const save=add(actions,'a',t('下載海報','Download poster'),'cta');save.download='8TSUN8-'+item.id.slice(-8)+'.png';save.href=src;
    }
   });
  }
  if(status==='pending'){change(t('通過申請','Approve'),'approved','go');change(t('不通過','Decline'),'declined')}
  if(status==='approved'){
   button(t('複製啟事連結','Copy alert link'),async()=>{await navigator.clipboard.writeText(link(item));$('msg').textContent=t('已複製','Copied')});
   change(t('確認已在 Instagram 發布','Confirm already posted'),'posted','go');
   add(a,'small',t('預覽海報後即可下載。請保留編號以便撤帖。','Preview to download. Keep the reference for removals.'));
  }
  if(status==='remove')change(t('確認已撤帖','Confirm removed'),'removed','go');
 }
}
async function run(fn){
 if(busy)return;busy=true;$('msg').textContent='';
 try{await fn()}catch(e){$('msg').textContent=['401','403'].includes(e.message)?t('請先登入商家後台。','Sign in to the merchant dashboard first.'):t('未能完成，請重新整理並核對最新狀態。','Could not complete. Refresh to check the current status.')}finally{busy=false}
}
function draw(){
 document.documentElement.lang=en?'en':'zh-Hant';
 $('home').textContent=t('‹ 商家後台','‹ Merchant dashboard');
 $('lang').textContent=t('EN','中文');
 $('title').textContent=t('Instagram 尋狗啟事審核','Instagram requests');
 $('help').textContent=(sample?t('Lucky 模擬審核，不會保存。','Sample only. Changes are not saved. '):'')+t('通過後，請下載海報並手動發布。此處不會自動發帖。','After approval, download the poster and publish manually. No automatic posts.');
 $('refresh').textContent=sample?t('重設示範','Reset demo'):t('重新整理','Refresh');
 run(async()=>show((await api('igList')).items));
}
$('lang').onclick=()=>{if(busy)return;en=!en;if(sample)mock[0].details=local()[0].details;draw()};
$('refresh').onclick=()=>{if(sample)mock=local();draw()};draw();
})();