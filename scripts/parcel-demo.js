// Preview-only harness. No network, addresses or customer order IDs.
const baseline={stage:4,carrier:'SF Express',number:'SF • DEMO 0388',notice:'sent',time:'2026-12-16T09:00:00Z',history:['12T03:10','12T07:25','13T02:20','15T06:40','16T09:00'].map((v,stage)=>({stage,time:'2026-12-'+v+':00Z'}))};
id='DEMO-0388';state={links:[{name:'Lucky'}],order:baseline};
tab=0;
function demoTrack(e){
 e.preventDefault();
 toast(t('示範運單 · 正式訂單會前往速遞公司的查件頁。','Demo only. Live orders open the carrier’s tracking page.'));
}
async function request(action,{data}={}){
 if(action==='ship'){
  const history=state.order.history.filter(h=>h.stage<data.stage),time=new Date().toISOString();
  history.push({stage:data.stage,time});
  state.order={...data,time,history,notice:data.stage>=4?'sent':''};
 }
 return state;
}
function demoRender(){
 document.documentElement.lang=locale();$('#lang').textContent=t('English','中文');
 $('#badge').textContent=t('預覽 · 不會發送電郵','Preview · No email sent');$('#ref').textContent=id;
 const titles=[t('尺寸','Size'),t('訂單','Order'),t('商家','Merchant'),t('電郵','Email')];
 $('nav').innerHTML=titles.map((v,i)=>'<button style="font-size:13px" class="'+(i===tab?'active':'')+'">'+v+'</button>').join('');
 $('nav').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{syncDraft();tab=i;render();scrollTo(0,0)});
 ui.innerHTML='';$('footer').innerHTML='';
 const o=state.order;
 if(tab===0){
  ui.innerHTML='<section style="margin-top:14px"><h2>'+t('HK$388 包括甚麼？','What’s included for HK$388?')+'</h2><details><summary>'+t('查看包含項目','View included items')+'</summary><div id="included"></div></details></section>';
  const tList=__LIST__;
  $('#included').innerHTML=tList.map(pair=>'<p>✓ '+t(...pair)+'</p>').join('');
  ui.querySelector('section').insertAdjacentHTML('beforeend','<h2>'+t('常見問題 · 狗牌有多大？','FAQ · How big is the tag?')+'</h2>'+__SIZE_FAQ__);
 }else if(tab===1){
  progress(o);
  $('#goProfile').textContent=t('預覽發貨電郵','Preview shipping email');
  $('#goProfile').onclick=()=>{tab=3;render();scrollTo(0,0)};
  if($('#parcelTrack'))$('#parcelTrack').onclick=demoTrack;
 }else if(tab===2){
  merchant(o);
  $('#noticeTip').insertAdjacentHTML('afterend','<p>'+t('此處只供模擬，請使用虛構資料。','Simulation only. Use sample data.')+'</p>');
 }else{
  if(o.stage<4){ui.innerHTML='<section>'+t('在商家頁選擇「已寄出」並儲存，即可預覽電郵。','Save Shipped under Merchant to preview the email.')+'</section>';return}
  ui.innerHTML=ParcelView.message({id,carrier:o.carrier,number:o.number,en,image:'/assets/lucky-custom-pet-tag-front.webp',demo:true}).html;
  ui.querySelectorAll('a').forEach(a=>a.onclick=a.hash==='#demo-track'?demoTrack:e=>{e.preventDefault();tab=1;render();scrollTo(0,0)});
 }
}
render();