// Keep the existing photo until the customer explicitly accepts the crop.
let nfcPhotoActiveSequence=0;
function nfcPhotoCopy(english,traditional){
  return TsunI18n.locale==='en'?english:traditional;
}
function syncNfcPhotoControls(){
  const busy=nfcPhotoActiveSequence!==0&&nfcPhotoActiveSequence===nfcPhotoSequence;
  const adjust=document.getElementById('nfcAdjustPhoto');
  if(adjust){adjust.hidden=!state.nfcProfile.photoData;adjust.disabled=busy;}
  for(const id of ['nfcPhotoInput','nfcPastePhoto']){
    const control=document.getElementById(id);
    if(control)control.disabled=busy;
  }
}
function queueNfcPhoto(source){
  if(!source)return Promise.resolve();
  const sequence=++nfcPhotoSequence,profile=state.nfcProfile;
  const previousFocus=document.activeElement;
  const button=document.getElementById('nfcContinueBtn');
  const status=document.getElementById('nfcPhotoStatus');
  const current=()=>sequence===nfcPhotoSequence&&profile===state.nfcProfile&&document.getElementById('petProfile')?.classList.contains('active');
  const savedMessage=()=>profile.photoData?nfcPhotoCopy('Photo added to the NFC profile.','照片已加入 NFC 檔案。'):'';
  nfcPhotoActiveSequence=sequence;
  button.disabled=true;
  status.textContent=nfcPhotoCopy('Opening photo adjustment…','正在開啟照片調整…');
  syncNfcPhotoControls();
  nfcPhotoTask=Promise.resolve().then(()=>{
    if(!current())return null;
    if(!window.TsunPhotoCrop?.edit)throw new Error(nfcPhotoCopy('Photo adjustment could not load. Please refresh and try again.','未能載入照片調整，請重新整理後再試。'));
    return window.TsunPhotoCrop.edit(source,{locale:TsunI18n.locale});
  }).then(data=>{
    if(!current())return;
    if(data){
      profile.photoData=data;
      renderNfcDraftCard();
    }
    status.textContent=savedMessage();
  }).catch(error=>{
    if(!current())return;
    const message=error?.message||nfcPhotoCopy('This photo could not be opened. Please choose another.','未能開啟照片，請選擇另一張。');
    status.textContent=message;
    toast(message,5000);
  }).finally(()=>{
    // An older file read must never unlock or overwrite a newer adjustment.
    if(sequence!==nfcPhotoSequence)return;
    nfcPhotoActiveSequence=0;
    button.disabled=false;
    syncNfcPhotoControls();
    if(current()&&previousFocus?.isConnected&&!previousFocus.disabled&&previousFocus.getClientRects?.().length){
      previousFocus.focus({preventScroll:true});
    }
  });
  return nfcPhotoTask;
}
function bindNfcPhotoAdjustment(){
  const adjust=document.getElementById('nfcAdjustPhoto');
  if(adjust&&!adjust.dataset.bound){
    adjust.dataset.bound='1';
    adjust.addEventListener('click',()=>{
      if(state.nfcProfile.photoData)queueNfcPhoto(state.nfcProfile.photoData);
    });
  }
  syncNfcPhotoControls();
}
