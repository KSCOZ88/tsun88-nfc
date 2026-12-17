(()=>{
 const opening=document.querySelector('.ts-journey-opening'),menu=document.querySelector('#tsOwnerPanel');
 if((!opening&&!menu)||document.querySelector('.lostPetsEntry,.ts-owner-link[data-directory]'))return;
 const icon='<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"><circle cx="10" cy="10" r="7.5"/><path d="m16 16 5 5M7.3 9.4Q7 7.3 8.8 7.6L10 8.4L11.2 7.6Q13 7.3 12.7 9.4Q12.4 10.8 10 12.5Q7.6 10.8 7.3 9.4"/></svg>';
 const arrow='<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="m9 6 6 6-6 6"/></svg>';
 const a=document.createElement('a');a.className='ts-owner-link';a.translate=false;
 a.innerHTML=icon+'<span></span>'+arrow;a.setAttribute('data-directory','');menu?.append(a);
 const main=a.cloneNode(true);main.className='lostPetsEntry';
 main.style.cssText='display:flex;align-items:center;justify-content:center;gap:10px;margin:20px auto 0;width:fit-content;max-width:94%;min-height:46px;padding:0 20px;border-radius:26px;background:#e4f4f1;color:#1e5a55;font-size:16px;font-weight:650;text-decoration:none;box-sizing:border-box;position:relative;z-index:1;touch-action:manipulation';
 const guide=document.getElementById('luckyTry');
 (guide||opening)?.after(main);
 function sync(){
  const en=document.documentElement.lang.startsWith('en');
  for(const link of [main,a]){
   link.href='/lost-pets.html?lang='+(en?'en':'zh-Hant');
   link.querySelector('span').textContent=en?'Lost Pets':'尋找走失毛孩';
  }
 }
 sync();window.addEventListener('tsun-language-change',sync);
 new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
})();
