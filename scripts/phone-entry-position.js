// The phone keyboard owns its viewport. Done only ends editing.
function bindPhoneDoneKey(input){
  input.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||event.isComposing||!matchMedia('(max-width:760px)').matches)return;
    event.preventDefault();
    input.blur();
  });
}
