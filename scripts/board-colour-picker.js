// Each existing order keeps its variant ID. Multiple legacy IDs can represent
// the same pair; the picker uses the first when creating a new combination.
const boardColours=__BOARD_COLOURS__;
const colourPairKeys=new Map();
for(const key of Object.keys(baseVariants)){
  const palette=TsunProfileTheme.paletteFor(key);
  const pair=palette.primary+palette.accent;
  if(!colourPairKeys.has(pair))colourPairKeys.set(pair,key);
}
const customBoardSources=new Set(Object.entries(baseVariants)
  .map(([,variant])=>variant.front).filter(src=>src.startsWith('/assets/board-colours/')));
const referenceBoardGeometry=__REFERENCE_GEOMETRY__;

function renderBaseLibrary(){
  const panel=document.getElementById('panel-base');
  if(!panel)return;
  const en=TsunI18n.locale==='en';
  const palette=decorBoardPalette(),white='#ffffff';
  if(!panel.dataset.pairPicker){
    panel.innerHTML='<h3 translate="no"></h3>';
    for(const layer of ['primary','accent']){
      const group=document.createElement('fieldset');
      group.className='board-colour-group';
      group.dataset.layer=layer;
      group.innerHTML='<legend translate="no"></legend><div class="board-swatches">'+
        boardColours.map(c=>'<button type="button" class="board-colour-choice" data-colour="'+c.hex+'" translate="no">'+
          '<i aria-hidden="true" style="--swatch:'+c.hex+'"></i><span></span></button>').join('')+'</div>';
      panel.append(group);
    }
    panel.addEventListener('click',event=>{
      const button=event.target.closest('.board-colour-choice');
      if(!button||button.disabled)return;
      const layer=button.closest('fieldset').dataset.layer,current=decorBoardPalette();
      if(current[layer]===button.dataset.colour)return;
      const pair=layer==='primary'?button.dataset.colour+current.accent:current.primary+button.dataset.colour;
      const key=colourPairKeys.get(pair);
      if(key)chooseBaseVariant(key);
    });
    panel.dataset.pairPicker='1';
  }
  panel.querySelector('h3').textContent=en?'Choose your tag colours':'選擇狗牌配色';
  for(const group of panel.querySelectorAll('fieldset')){
    const upper=group.dataset.layer==='primary';
    const selected=upper?palette.primary:palette.accent,other=upper?palette.accent:palette.primary;
    const colourName=c=>en?c.en:c.zh;
    const title=upper?(en?'Upper plate':'上底板'):(en?'Lower plate & loop':'下底板與掛孔');
    group.querySelector('legend').textContent=title+' · '+colourName(boardColours.find(c=>c.hex===selected));
    [...group.querySelectorAll('button')].forEach((button,i)=>{
      const c=boardColours[i],blocked=c.hex===white&&other===white;
      button.disabled=blocked;
      button.setAttribute('aria-pressed',String(c.hex===selected));
      button.querySelector('span').textContent=colourName(c);
      button.title=blocked?(en?'White cannot be paired with white':'上下底板不能同時選白色'):colourName(c);
    });
  }
}
window.addEventListener('tsun-language-change',renderBaseLibrary);
