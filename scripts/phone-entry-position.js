// On a phone, Done dismisses the keyboard without advancing to another field.
function bindOwnerContactReview(input){
  input.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||event.isComposing||event.keyCode===229||!matchMedia('(max-width:760px)').matches)return;
    event.preventDefault();
    input.blur();
  });
}
