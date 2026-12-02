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

// Decode offscreen so a cold image request never empties the visible board.
let colourPreviewRequest=0;
async function refreshColourPreview(){
  const request=++colourPreviewRequest;
  renderBaseLibrary();
  const board=document.getElementById('builderPreview');
  const previous=board.querySelector('.board-bg');
  if(!previous||currentBuilderTab()!=='base'){renderAll();return;}
  const variant=state.baseVariant;
  const current=()=>request===colourPreviewRequest&&state.baseVariant===variant&&
    currentBuilderTab()==='base'&&previous.parentElement===board;
  const source=boardFrontSrc();
  const next=previous.getAttribute('src')===source?previous:new Image();
  if(next!==previous){
    next.className=previous.className;
    next.alt=previous.alt;
    next.src=source;
  }
  try{
    await next.decode();
    if(!current())return;
    const name=board.querySelector('.board-name-svg');
    const job=name&&bandNameJobs.get(name);
    const band=await nameBandGeometry(next);
    if(!current())return;
    if(next!==previous)previous.replaceWith(next);
    if(name){
      const ink=currentNameInk(),text=name.querySelector('text');
      text.style.fill=ink;
      text.style.stroke=ink;
      applySharedNameFinish(name);
      if(job){
        const position=()=>{
          if(name.isConnected&&next.parentElement===board&&job.ink){
            job.band=band;
            alignNameToBand(board,name,band,job.ink);
          }
        };
        if(job.ink)position();else job.promise.then(position);
      }
    }
    if(state.decorItems.front.length)renderDecor(board.querySelector('.decor-layer'),'front');
  }catch(error){
    if(current())toast(TsunI18n.locale==='en'?'Tap the colour again to reload the preview.':'請再點一下顏色以重新載入預覽。');
  }
}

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
      if(current[layer]===button.dataset.colour){
        if(document.querySelector('#builderPreview .board-bg')?.getAttribute('src')!==boardFrontSrc())refreshColourPreview();
        return;
      }
      const pair=layer==='primary'?button.dataset.colour+current.accent:current.primary+button.dataset.colour;
      const key=colourPairKeys.get(pair);
      if(key)chooseBaseVariant(key,refreshColourPreview);
    });
    panel.dataset.pairPicker='1';
  }
  const setText=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
  setText(panel.querySelector('h3'),en?'Choose your tag colours':'選擇狗牌配色');
  for(const group of panel.querySelectorAll('fieldset')){
    const upper=group.dataset.layer==='primary';
    const selected=upper?palette.primary:palette.accent,other=upper?palette.accent:palette.primary;
    const colourName=c=>en?c.en:c.zh;
    const title=upper?(en?'Upper plate':'上底板'):(en?'Lower plate & loop':'下底板與掛孔');
    setText(group.querySelector('legend'),title+' · '+colourName(boardColours.find(c=>c.hex===selected)));
    [...group.querySelectorAll('button')].forEach((button,i)=>{
      const c=boardColours[i],blocked=c.hex===white&&other===white;
      button.disabled=blocked;
      button.setAttribute('aria-pressed',String(c.hex===selected));
      setText(button.querySelector('span'),colourName(c));
      button.title=blocked?(en?'White cannot be paired with white':'上下底板不能同時選白色'):colourName(c);
    });
  }
}
window.addEventListener('tsun-language-change',renderBaseLibrary);
