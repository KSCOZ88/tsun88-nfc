// Shared by touch, mouse and keyboard selection.
const portraitGrid = (() => {
  let anchor, menu, gesture, blockedClick, previousHost;
  const remembered = new Map();
  const desiredSources = new WeakMap();
  const listKeys = new WeakMap();
  const en = () => TsunI18n.locale === 'en';
  const tileOf = target => target?.closest?.('[data-portrait-tile]');
  const colourOf = breed => breed.key === state.selectedBreedKey && breed.colors.includes(state.selectedBreedColor)
    ? state.selectedBreedColor : remembered.get(breed.key) || breed.colors[0];

  function select(breed, colour) {
    const previousKey = state.selectedBreedKey;
    close();
    window.dispatchEvent(new Event('tsun-avatar-selection'));
    window.tsunPreviewBark?.stop();
    portraitChosen = true;
    state.selectedBreedKey = breed.key;
    state.selectedBreedColor = colour;
    remembered.set(breed.key, colour);
    syncNfcBreedFromSelection();
    const board = document.getElementById('builderPreview');
    renderVisibleBoard(board, 'front');
    const dog = board.querySelector('.board-dog');
    if (board.hasAttribute('data-awaiting-portrait')) {
      const reveal = () => {
        if (state.selectedBreedKey === breed.key && state.selectedBreedColor === colour)
          board.removeAttribute('data-awaiting-portrait');
      };
      if (dog && !dog.complete) whenTagImageLoads(dog).then(reveal);
      else reveal();
    }
    for (const key of new Set([previousKey, breed.key])) {
      const tile = previousHost?.querySelector('[data-portrait-tile="'+CSS.escape(key || '')+'"]');
      if (tile) updateTile(tile);
    }
    breedRenderKeys.delete(previousHost);
    if (window.tsunPreviewReaction) window.tsunPreviewReaction();
    else window.tsunPreviewBark?.play(breed.key);
  }

  function cancelHold() {
    if (gesture) clearTimeout(gesture.timer);
    gesture = null;
  }
  function close(restoreFocus = false) {
    if (!menu) return;
    menu.remove();
    menu = null;
    anchor.querySelectorAll('[aria-expanded]').forEach(b => b.setAttribute('aria-expanded','false'));
    if (restoreFocus && anchor.isConnected) anchor.querySelector('button').focus({preventScroll:true});
    anchor = null;
  }
  function position() {
    if (!menu) return;
    const r = anchor.getBoundingClientRect();
    if (!anchor.isConnected || !r.height || r.bottom < 0 || r.top > innerHeight) { close(); return; }
    const w = menu.offsetWidth, h = menu.offsetHeight;
    const sticky = document.querySelector('.mobile-builder-nav')?.getBoundingClientRect();
    const topLimit = sticky && sticky.bottom > 0 && sticky.bottom < r.bottom ? sticky.bottom : 0;
    const below = r.top - h - 9 < topLimit;
    const x = Math.max(8, Math.min(innerWidth-w-8, r.left+r.width/2-w/2));
    const y = below ? r.bottom+8 : r.top-h-8;
    menu.style.left = x+'px';
    menu.style.top = Math.max(8,Math.min(innerHeight-h-8,y))+'px';
    menu.style.setProperty('--tip',Math.max(15,Math.min(w-15,r.left+r.width/2-x))+'px');
    menu.toggleAttribute('data-below',below);
  }
  function open(tile, keyboard = false) {
    const breed = breedByKey(tile.dataset.portraitTile);
    if (breed.colors.length < 2) return;
    close();
    anchor = tile;
    menu = document.createElement('div');
    menu.className = 'portrait-tones'; menu.translate = false;
    menu.style.setProperty('--tone-count',breed.colors.length);
    menu.setAttribute('role','group');
    menu.setAttribute('aria-label',TsunI18n.t(breed.name)+' · '+(en()?'Coat colour':'毛色'));
    menu.innerHTML = '<div class="portrait-tone-row">'+breed.colors.map(c =>
      '<button type="button" data-tone="'+escapeHtml(c)+'" aria-pressed="'+(colourOf(breed)===c)+'"><span class="portrait-thumb" aria-hidden="true"><img draggable="false" alt="" src="'+breedAvatar(breed,c)+'"></span><span>'+escapeHtml(TsunI18n.t(c))+'</span></button>'
    ).join('')+'</div>';
    document.body.append(menu);
    for (const image of menu.querySelectorAll('img')) image.decode().catch(()=>{});
    tile.querySelectorAll('[aria-expanded]').forEach(b=>b.setAttribute('aria-expanded','true'));
    menu.addEventListener('click',event=>{
      const b=event.target.closest('[data-tone]');
      if (b) { select(breed,b.dataset.tone); if (!event.detail) focusBreed(breed.key); }
    });
    position();
    if (keyboard && menu) menu.querySelector('[aria-pressed=true]').focus({preventScroll:true});
  }
  function focusBreed(key) {
    document.querySelector('[data-portrait-tile="'+CSS.escape(key)+'"] button')?.focus({preventScroll:true});
  }
  function bind(host) {
    if (previousHost===host) return;
    previousHost=host;
    host.addEventListener('pointerdown',e=>{
      cancelHold(); blockedClick=null;
      const tile=tileOf(e.target);
      if (!tile || !e.isPrimary || e.button!==0 || e.target.closest('.portrait-more') || breedByKey(tile.dataset.portraitTile).colors.length<2) return;
      gesture={id:e.pointerId,tile,x:e.clientX,y:e.clientY,held:false};
      gesture.timer=setTimeout(()=>{gesture.held=true;open(tile);},420);
    });
    document.addEventListener('pointermove',e=>{
      if (gesture?.id===e.pointerId && !gesture.held && Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>9) cancelHold();
    });
    host.addEventListener('touchmove',e=>{if (gesture?.held && e.cancelable) e.preventDefault();},{passive:false});
    document.addEventListener('pointercancel',cancelHold);
    document.addEventListener('pointerup',e=>{
      if (gesture?.id!==e.pointerId) return;
      const {held,tile}=gesture;
      cancelHold();
      if (!held) return;
      blockedClick={tile,until:performance.now()+650};
      const option=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-tone]');
      if (option && menu?.contains(option)) select(breedByKey(tile.dataset.portraitTile),option.dataset.tone);
    });
    host.addEventListener('contextmenu',e=>{const tile=tileOf(e.target);if(tile){e.preventDefault();if(e.pointerType==='mouse')open(tile);}});
    host.addEventListener('click',e=>{
      const tile=tileOf(e.target);
      if (!tile) return;
      if (blockedClick?.tile===tile && performance.now()<blockedClick.until && e.detail) {blockedClick=null;return;}
      if(e.target.closest('.portrait-more')) { if(anchor===tile)close();else open(tile,!e.detail);return; }
      const breed=breedByKey(tile.dataset.portraitTile);
      select(breed,colourOf(breed)); if (!e.detail) focusBreed(breed.key);
    });
    document.addEventListener('pointerdown',e=>{if(menu&&!menu.contains(e.target)&&!anchor.contains(e.target))close();},true);
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&menu){e.preventDefault();close(true);return;}
      if(menu&&menu.contains(e.target)&&['ArrowLeft','ArrowRight'].includes(e.key)){
        const buttons=[...menu.querySelectorAll('button')], i=buttons.indexOf(e.target);
        buttons[(i+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length].focus();
        e.preventDefault();
      }else if(e.key==='ArrowDown'&&tileOf(e.target)){e.preventDefault();open(tileOf(e.target),true);}
    });
    document.addEventListener('focusin',e=>{if(menu&&!anchor.contains(e.target)&&!menu.contains(e.target))close();});
    window.addEventListener('resize',position);
    document.addEventListener('scroll',e=>{if(menu&&!menu.contains(e.target))position();},true);
    window.addEventListener('tsun-language-change',()=>{close();renderFaceOptions();});
    new MutationObserver(()=>{if(menu&&!anchor.getClientRects().length)close();}).observe(document.getElementById('panel-face'),{attributes:true,attributeFilter:['class']});
  }
  function updateThumbnail(img, src) {
    if (desiredSources.get(img) === src) return;
    if (img.getAttribute('src') === src) {
      desiredSources.delete(img);
      return;
    }
    desiredSources.set(img, src);
    const next = new Image();
    next.src = src;
    next.decode().then(() => {
      if (img.isConnected && desiredSources.get(img) === src) img.src = src;
    }).finally(() => {
      if (desiredSources.get(img) === src) desiredSources.delete(img);
    }).catch(() => {}); // Keep the current coat visible if the next image fails to load.
  }

  function updateTile(tile) {
    const breed = breedByKey(tile.dataset.portraitTile);
    const button = tile.querySelector('.portrait-pick');
    const pressed = String(portraitChosen && state.selectedBreedKey === breed.key);
    if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
    updateThumbnail(button.querySelector('img'), breedAvatar(breed, colourOf(breed)));
  }

  function updateBoard(board, markup) {
    const old = board.querySelector('.board-dog, .board-dog-placeholder');
    const template = document.createElement('template');
    template.innerHTML = markup;
    const next = template.content.firstElementChild;
    if (!old || !next) return;
    if (old.tagName !== 'IMG' || next.tagName !== 'IMG') {
      old.replaceWith(next);
      if (next.tagName === 'IMG') fitPetPortrait(next);
      return;
    }
    const src = next.getAttribute('src');
    old.alt = next.alt;
    old.className = next.className;
    old.dataset.frontDecor = next.dataset.frontDecor;
    old.fetchPriority = 'high';
    if (old.getAttribute('src') !== src) old.src = src;
    const fit = () => {
      if (old.isConnected && old.getAttribute('src') === src) return fitPetPortrait(old);
    };
    if (old.complete && old.naturalWidth) fit();
    else old.portraitFitPromise = whenTagImageLoads(old).then(fit);
  }

  function render(host, breeds) {
    const listKey = JSON.stringify([TsunI18n.locale, ...breeds.map(b => b.key)]);
    if (listKeys.get(host) === listKey) {
      host.querySelectorAll('[data-portrait-tile]').forEach(updateTile);
      return;
    }
    listKeys.set(host, listKey);
    cancelHold();close();bind(host);
    const help=document.querySelector('#panel-face .hint-text');
    if(help){help.parentElement.translate=false;help.textContent=en()?'Tap a dog to select it. Hold to choose its coat colour.':'輕點選擇狗狗，長按頭像選毛色。';}
    host.innerHTML=breeds.map(b=>{
      const name=escapeHtml(TsunI18n.t(b.name)), multi=b.colors.length>1;
      const selected=portraitChosen&&state.selectedBreedKey===b.key;
      const moreLabel=escapeHtml(TsunI18n.t(b.name)+(en()?' · Coat colours':' · 選擇毛色'));
      return '<div class="portrait-tile" data-portrait-tile="'+b.key+'" translate="no"><button class="portrait-pick" type="button" aria-pressed="'+selected+'"'+(multi?' aria-expanded="false"':'')+'><span class="portrait-thumb" aria-hidden="true"><img alt="" draggable="false" loading="lazy" src="'+breedAvatar(b,colourOf(b))+'"></span><span>'+name+'</span></button>'+
        (multi?'<button class="portrait-more" type="button" aria-expanded="false" aria-label="'+moreLabel+'">•••</button>':'')+'</div>';
    }).join('') || '<div class="breed-empty">没有找到匹配的犬种，换个关键词试试。</div>';
  }
  return {render,updateBoard};
})();
