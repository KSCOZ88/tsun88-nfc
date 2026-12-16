'use strict';
window.tagSize=function(container,en,open=false){
 const t=(zh,eng)=>en?eng:zh;
 const el=document.createElement('details');el.className='tagMeasure';el.open=open;
 el.innerHTML=`<summary>${t('尺寸與材質','Size & materials')}<span>38 × 50 mm</span></summary>
 <svg viewBox="0 0 310 246" role="img" aria-label="${t('闊 38 毫米，高 50 毫米','38 mm wide, 50 mm tall')}">
 <image href="/size-lucky.svg" x="72" y="42" width="144.4" height="190"/>
 <g stroke="#54787e" fill="none" stroke-width="1.3"><path d="M72 36V16m0 10h39m66 0h39.4m0-10v20M223 42h22m-11 0v76m0 38v76m-11 0h22"/></g>
 <g fill="#234953" font-size="15" font-weight="600" text-anchor="middle"><text x="144" y="31">38 mm</text><text x="250" y="142">50 mm</text></g></svg>
 <p>${t('PLA 材質，內嵌 NFC 晶片。可防日常潑水及小雨，游泳或長時間接觸水前請先取下。','Made of PLA with an embedded NFC chip. Suitable for splashes and light rain. Remove before swimming or prolonged water exposure.')}</p>
 <a target="_blank" rel="noopener" href="/tag-size-${en?'en':'zh'}.pdf">${t('下載 1:1 試戴紙樣','Download life-size template')} ↓</a>
 <small>${t('螢幕僅供示意。請以 100% 列印，剪下後放在項圈或胸背帶旁比較。','Illustration only. Print at 100%, cut out and compare with a collar or harness.')}</small>`;
 container.querySelector('.tagMeasure')?.remove();container.append(el);
 el.addEventListener('toggle',()=>{if(el.open&&!open)el.scrollIntoView({block:'nearest'})});
};