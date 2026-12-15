// Evaluate this file in the assembled storefront, then call
// renderRefreshedHomePortraits({profiles, catalogue, tileKeys}).
// The supplied profile records and tile palette stay separate: a showcase can
// reuse a dog on another board without changing the customizer's catalogue.
// Returned WebP data URLs are saved by the caller; this helper sends no requests
// other than loading the same local artwork used by the storefront renderer.
async function renderRefreshedHomePortraits({profiles, catalogue, tileKeys}) {
  if (!Array.isArray(profiles) || !catalogue?.tiles || !Array.isArray(tileKeys)) {
    throw new TypeError('Supply profiles, a wave catalogue and the tile keys to render');
  }
  const byBase = new Map(profiles.map(profile => [profile.base, profile]));
  const opening = new Set((catalogue.rows || []).flatMap(row => row.slice(0, 8)));
  const keys = [...new Set(tileKeys)];
  const designs = keys.map(key => {
    const tile = catalogue.tiles[key];
    const profile = tile && byBase.get(tile.profileBase);
    const breed = profile && breedByKey(profile.key);
    if (!tile || !profile || !baseVariants[key] || !breed?.colors.includes(profile.color)) {
      throw new Error('Unknown showcase tile, profile, board or coat: ' + key);
    }
    if (!breedAvatar(breed, profile.color)) throw new Error('Missing portrait for ' + key);
    return {key, tile, profile};
  });

  const originalState = {...state};
  const hasPortraitChoice = typeof portraitChosen !== 'undefined';
  const originalChoice = hasPortraitChoice ? portraitChosen : undefined;
  const host = document.createElement('div');
  host.className = 'page';
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'display:block;position:fixed;left:-10000px;top:0;width:350px;pointer-events:none';
  document.body.append(host);
  const boards = [];
  const result = {};

  function webp(image, width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, width, height);
    const data = canvas.toDataURL('image/webp', 1);
    if (!data.startsWith('data:image/webp;base64,')) {
      throw new Error('This browser cannot export WebP showcase artwork');
    }
    return data;
  }

  try {
    await document.fonts.ready;
    for (const {key, tile, profile} of designs) {
      // Use the current shared render and silhouette fit. In particular, the
      // old homepage imageBox values do not describe refreshed source padding.
      applyTagDesign({
        ...originalState,
        baseVariant: key,
        petName: profile.name,
        selectedBreedKey: profile.key,
        selectedBreedColor: profile.color,
        decorItems: {front: [], back: []}
      });
      if (hasPortraitChoice) portraitChosen = true;
      const board = document.createElement('div');
      board.className = 'board';
      board.id = 'refreshedHomePortrait_' + key;
      board.style.cssText = 'width:350px!important;height:399px!important;max-width:none!important;max-height:none!important;transform:none!important';
      host.append(board);
      boards.push(board);
      renderBoard(board, 'front', profile.name);
      const captured = await captureEmailBoard(board, '');
      const image = await loadExportImage(captured);
      const portrait = board.querySelector('.board-dog');
      if (!portrait?.naturalWidth) throw new Error('Showcase portrait did not load: ' + key);
      const bounds = board.getBoundingClientRect();
      const fitted = portrait.getBoundingClientRect();
      result[key] = {
        webp: webp(image, 448, 511),
        opening: opening.has(key) ? webp(image, 248, 283) : null,
        profileBase: tile.profileBase,
        breedKey: profile.key,
        coat: profile.color,
        name: profile.name,
        portraitSource: portrait.getAttribute('src'),
        portraitFit: portrait.dataset.portraitClearance || '',
        imageBox: [fitted.left - bounds.left, fitted.top - bounds.top, fitted.width, fitted.height]
      };
    }
    return result;
  } finally {
    for (const board of boards) {
      if (typeof colourBandResize !== 'undefined') colourBandResize.unobserve(board);
      if (typeof portraitClearanceObserver !== 'undefined') portraitClearanceObserver.unobserve(board);
    }
    host.remove();
    for (const key of Object.keys(state)) if (!Object.hasOwn(originalState, key)) delete state[key];
    Object.assign(state, originalState);
    if (hasPortraitChoice) portraitChosen = originalChoice;
  }
}
