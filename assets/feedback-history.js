'use strict';
window.TsunFeedbackHistory = function(list,rows,english,loadPhoto) {
  const fmt=new Intl.DateTimeFormat(english?'en-HK':'zh-HK',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Hong_Kong'});
  const label=(zh,en)=>english?en:zh;
  list.replaceChildren();
  for(const row of rows) {
    const item=document.createElement('li'), heading=document.createElement('strong');
    heading.textContent=row.kind==='note'?(row.name || label('留言','Note')):
      row.kind==='like'?label('讚好','Liked'):label('取消讚好','Removed like');
    const date=document.createElement('time');
    date.dateTime=row.created;date.textContent=fmt.format(new Date(row.created));
    item.append(heading,' · ',date);
    if(row.message) {
      const note=document.createElement('p');note.textContent=row.message;item.append(note);
    }
    if(row.has_photo) {
      const button=document.createElement('button');button.type='button';button.textContent=label('查看相片','View photo');
      button.onclick=async()=>{
        button.disabled=true;
        try {
          const img=new Image();img.alt=row.name || label('寵物相片','Pet photo');
          img.src=await loadPhoto(row);img.style.maxWidth='100%';img.style.maxHeight='280px';button.replaceWith(img);
        } catch {button.disabled=false;button.textContent=label('重試載入相片','Retry photo');}
      };
      item.append(button);
    }
    list.append(item);
  }
};
