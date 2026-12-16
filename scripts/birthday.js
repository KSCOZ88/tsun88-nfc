(()=>{
 'use strict';
 const dialog=document.getElementById('nfcBirthDateDialog');
 const checkout=document.getElementById('nfcBirthDate');
 let input,trigger;
 const $=id=>document.getElementById(id),englishMonths=['January','February','March','April','May','June','July','August','September','October','November','December'];
 const strings={en:{title:'Date of birth',empty:'Select date',close:'Close',previous:'Previous month',next:'Next month',clear:'Clear',done:'Done',day:'Choose a day',month:'Choose month',year:'Choose year',weekdays:['Sun','Mon','Tue','Wed','Thu','Fri','Sat']},zh:{title:'出生日期',empty:'選擇日期',close:'關閉',previous:'上一個月',next:'下一個月',clear:'清除',done:'完成',day:'選擇日期',month:'選擇月份',year:'選擇年份',weekdays:['日','一','二','三','四','五','六']}};
 const isEnglish=()=>!document.documentElement.lang.startsWith('zh');
 const copy=()=>strings[isEnglish()?'en':'zh'];
 const today=()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),d.getDate());};
 const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 function parse(value){
  const parts=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value||'');if(!parts)return null;
  const d=new Date(+parts[1],+parts[2]-1,+parts[3]);return iso(d)===value?d:null;
 }
 const months=()=>isEnglish()?englishMonths:Array.from({length:12},(_,i)=>`${i+1}月`);
 const fullDate=d=>isEnglish()?`${d.getDate()} ${englishMonths[d.getMonth()]} ${d.getFullYear()}`:`${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日`;
 let draft='',view=today(),panel='days';
 function format(value,english=isEnglish()){
  const d=parse(value);
  if(!d)return strings[english?'en':'zh'].empty;
  return english?String(d.getDate()).padStart(2,'0')+' '+englishMonths[d.getMonth()].slice(0,3)+' '+d.getFullYear():
   d.getFullYear()+'年'+(d.getMonth()+1)+'月'+d.getDate()+'日';
 }
 function sync(){
  if(!checkout)return;
  const btn=$('nfcBirthDateButton');
  btn.dataset.empty=String(!parse(checkout.value));
  btn.lang=isEnglish()?'en':'zh-Hant';
  $('nfcBirthDateValue').textContent=format(checkout.value);
 }
 // Keep the existing ISO field in FormData. Only the visible button is localized.
 function attach(field){
  if(!field||field.type==='hidden'||typeof dialog.showModal!=='function')return;
  const button=document.createElement('button');
  button.type='button';button.className='ts-birthday';
  button.setAttribute('translate','no');
  button.setAttribute('aria-haspopup','dialog');
  button.setAttribute('aria-expanded','false');
  button.setAttribute('aria-controls',dialog.id);
  const caption=field.closest('label').textContent.trim();
  function update(){
   button.textContent=format(field.value);
   button.setAttribute('aria-label',caption+' '+button.textContent);
   button.lang=isEnglish()?'en':'zh-Hant';
  }
  field.type='hidden';field.hidden=true;
  field.after(button);
  field.addEventListener('input',update);
  button.onclick=()=>openPicker(field,button);
  update();
 }
 function dayButton(d){
  const button=document.createElement('button');button.type='button';button.dataset.date=iso(d);button.textContent=d.getDate();
  button.setAttribute('aria-label',fullDate(d));button.setAttribute('aria-pressed',String(iso(d)===draft));
  if(iso(d)===iso(today()))button.setAttribute('aria-current','date');
  button.disabled=d>today();return button;
 }
 function render(){
  const t=copy(),year=view.getFullYear(),month=view.getMonth();dialog.lang=isEnglish()?'en':'zh-Hant';
  $('nfcDateTitle').textContent=t.title;$('nfcDateClose').setAttribute('aria-label',t.close);
  $('nfcDateClear').textContent=t.clear;$('nfcDateDone').textContent=t.done;$('nfcDateDone').disabled=!parse(draft);
  $('nfcDatePrevious').setAttribute('aria-label',t.previous);$('nfcDateNext').setAttribute('aria-label',t.next);
  $('nfcDatePrevious').disabled=year<=1900&&month===0;
  $('nfcDateNext').disabled=year===today().getFullYear()&&month>=today().getMonth();
  $('nfcDatePrevious').hidden=$('nfcDateNext').hidden=panel!=='days';
  $('nfcDateMonth').textContent=months()[month];$('nfcDateYear').textContent=String(year);
  for(const [id,key]of [['nfcDateMonth','month'],['nfcDateYear','year']]){
   $(id).setAttribute('aria-label',t[key]+': '+$(id).textContent);$(id).setAttribute('aria-expanded',String(panel===key+'s'));
  }
  $('nfcDateCalendar').hidden=panel!=='days';$('nfcDateMonths').hidden=panel!=='months';$('nfcDateYears').hidden=panel!=='years';
  if(panel==='months'){
   $('nfcDateMonths').replaceChildren(...months().map((name,i)=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.dataset.month=i;b.setAttribute('aria-pressed',String(i===month));b.disabled=year===today().getFullYear()&&i>today().getMonth();return b;}));
  }else if(panel==='years'){
   const start=Math.max(today().getFullYear(),year),years=[];
   for(let y=start;y>=1900;y--){const b=document.createElement('button');b.type='button';b.textContent=y;b.dataset.year=y;b.setAttribute('aria-pressed',String(y===year));years.push(b);}
   $('nfcDateYears').replaceChildren(...years);
  }else{
   $('nfcDateWeekdays').replaceChildren(...t.weekdays.map(name=>{const s=document.createElement('span');s.textContent=name;return s;}));
   $('nfcDateDays').setAttribute('aria-label',t.day);const cells=[];
   const first=new Date(year,month,1),count=new Date(year,month+1,0).getDate();
   for(let i=0;i<first.getDay();i++){const s=document.createElement('span');s.setAttribute('aria-hidden','true');cells.push(s);}
   for(let day=1;day<=count;day++)cells.push(dayButton(new Date(year,month,day)));
   $('nfcDateDays').replaceChildren(...cells);
  }
 }
 function focusDay(value=draft){const b=dialog.querySelector(`[data-date="${value}"]`);(b&&!b.disabled?b:$('nfcDateDays').querySelector('button:not(:disabled)'))?.focus({preventScroll:true});}
 function close(){dialog.close();}
 function commit(value){input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));sync();close();}
 function openPicker(field,button){
  input=field;trigger=button;
  draft=input.value;view=parse(draft)||today();view=new Date(view.getFullYear(),view.getMonth(),1);panel='days';render();
  trigger.setAttribute('aria-expanded','true');dialog.showModal();focusDay(draft||iso(today()));
 }
 $('nfcDateClose').addEventListener('click',close);
 dialog.addEventListener('close',()=>{trigger.setAttribute('aria-expanded','false');trigger.focus({preventScroll:true});input=trigger=null;});
 dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();});
 $('nfcDateClear').addEventListener('click',()=>commit(''));
 $('nfcDateDone').addEventListener('click',()=>{if(parse(draft))commit(draft);});
 $('nfcDatePrevious').addEventListener('click',()=>{view=new Date(view.getFullYear(),view.getMonth()-1,1);render();});
 $('nfcDateNext').addEventListener('click',()=>{view=new Date(view.getFullYear(),view.getMonth()+1,1);render();});
 $('nfcDateMonth').addEventListener('click',()=>{panel=panel==='months'?'days':'months';render();if(panel==='months')$('nfcDateMonths').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});});
 $('nfcDateYear').addEventListener('click',()=>{panel=panel==='years'?'days':'years';render();if(panel==='years'){const b=$('nfcDateYears').querySelector('[aria-pressed="true"]');b?.scrollIntoView({block:'nearest'});b?.focus({preventScroll:true});}});
 $('nfcDateMonths').addEventListener('click',e=>{const b=e.target.closest('[data-month]');if(!b||b.disabled)return;view=new Date(view.getFullYear(),Number(b.dataset.month),1);panel='days';render();focusDay();});
 $('nfcDateYears').addEventListener('click',e=>{const b=e.target.closest('[data-year]');if(!b)return;const y=Number(b.dataset.year),m=y===today().getFullYear()?Math.min(view.getMonth(),today().getMonth()):view.getMonth();view=new Date(y,m,1);panel='days';render();focusDay();});
 $('nfcDateDays').addEventListener('click',e=>{const b=e.target.closest('[data-date]');if(!b||b.disabled)return;draft=b.dataset.date;render();focusDay();});
 $('nfcDateDays').addEventListener('keydown',e=>{
  const b=e.target.closest('[data-date]');if(!b)return;const d=parse(b.dataset.date);let next;
  const steps={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-d.getDay(),End:6-d.getDay()};
  if(e.key in steps){next=new Date(d);next.setDate(next.getDate()+steps[e.key]);}
  else if(e.key==='PageUp'||e.key==='PageDown'){const m=d.getMonth()+(e.key==='PageUp'?-1:1);next=new Date(d.getFullYear(),m,Math.min(d.getDate(),new Date(d.getFullYear(),m+1,0).getDate()));}
  else return;
  e.preventDefault();if(next>today()||next.getFullYear()<1900)return;view=new Date(next.getFullYear(),next.getMonth(),1);render();focusDay(iso(next));
 });
 if(checkout){
  const btn=$('nfcBirthDateButton');
  btn.addEventListener('click',()=>openPicker(checkout,btn));
  checkout.addEventListener('input',sync);checkout.addEventListener('change',sync);
 }
 window.addEventListener('tsun-language-change',()=>{sync();if(dialog.open)render();});
 window.TsunBirthDate={sync,attach,format};sync();
})();
