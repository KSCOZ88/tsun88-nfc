  const waveCatalogue = __WAVE_CATALOGUE__;
  const profilesByBase = new Map(configs.map(dog => [dog.base, dog]));
  const waveDesigns = Object.entries(waveCatalogue.tiles).map(([base, art]) => ({
    ...profilesByBase.get(art.profileBase), ...art, base
  }));
  const waveIndex = new Map(waveDesigns.map((dog, i) => [dog.base, i]));
  const waveRows = waveCatalogue.rows.map(row => row.map(base => waveIndex.get(base)));

  function paintWaveArtwork(slot, item, compact) {
    // Mobile and desktop use their original, separately cached tag artwork.
    slot.img.src = (compact && item.opening) || item.src;
  }
