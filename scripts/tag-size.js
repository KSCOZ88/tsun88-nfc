'use strict';
window.tagSize=function(container,en,open=false){
 const t=(zh,eng)=>en?eng:zh;
 const el=document.createElement('details');el.className='tagMeasure';el.open=open;
 el.innerHTML=`<summary>${t('尺寸與材質','Size & materials')}<span>38 × 50 mm</span></summary>
 <svg viewBox="0 0 310 270" role="img" aria-label="${t('狗牌闊 38 毫米，連鑰匙扣總高 50 毫米','Tag 38 mm wide, 50 mm tall including the key ring')}">
 <image href="/assets/lucky-custom-pet-tag-front.webp" x="48.8" y="13" width="190.4" height="217.6"/>
 <g stroke="#54787e" fill="none" stroke-width="1.25"><path d="M60 237v17m0-8h51m66 0h51m0-9v17M231 13.5h19m-10 0v89.25m0 38v89.25m-9 0h19"/></g>
 <g fill="#234953" font-size="15" font-weight="600" text-anchor="middle"><text x="144" y="251">38 mm</text><text x="254" y="126.75">50 mm</text></g></svg>
 <div style="font-size:14px;color:#225957;font-weight:600;text-align:center">${t('連鑰匙扣總高 50 毫米','Total height including the key ring: 50 mm')}</div>
 <p>${t('PLA 材質，內嵌 NFC 晶片。可防日常潑水及小雨，游泳或長時間接觸水前請先取下。','Made of PLA with an embedded NFC chip. Suitable for splashes and light rain. Remove before swimming or prolonged water exposure.')}</p>
 <a target="_blank" rel="noopener" href="/tag-size-${en?'en':'zh'}.pdf">${t('下載 1:1 試戴紙樣','Download life-size template')} ↓</a>
 <small>${t('螢幕僅供示意。請以 100% 列印，剪下後放在項圈或胸背帶旁比較。','Illustration only. Print at 100%, cut out and compare with a collar or harness.')}</small>`;
 container.querySelector('.tagMeasure')?.remove();container.append(el);
 el.addEventListener('toggle',()=>{if(el.open&&!open)el.scrollIntoView({block:'nearest'})});
};