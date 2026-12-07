  // Keep each original dog linked to its demo profile. A colour pair is
  // identified by its two swatches, since some legacy plates are aliases.
  function buildWaveDesigns() {
    const available = new Map(colourPairKeys);
    const originals = configs.map(dog => {
      const {primary, accent} = decorBoardPalette(dog.base);
      return {...dog, profileBase: dog.base, base: available.delete(primary + accent) ? dog.base : null};
    });
    const remaining = [...available.values()];
    for (const dog of originals) {
      if (!dog.base) dog.base = remaining.shift();
    }
    // Pair additional boards with the same dogs as the original preview.
    const designs = [];
    for (const [i, dog] of originals.entries()) {
      designs.push(dog);
      const start = Math.floor(i * remaining.length / originals.length);
      const end = Math.floor((i + 1) * remaining.length / originals.length);
      for (let j = start; j < end; j++) {
        const model = originals[(i + Math.floor(originals.length / 2)) % originals.length];
        designs.push({...model, base: remaining[j]});
      }
    }
    const byPair = new Map(designs.map(dog => {
      const {primary, accent} = decorBoardPalette(dog.base);
      return [primary + accent, dog];
    }));
    const rank = {green: 0, pink: 1, blue: 2, orange: 3, white: 4, red: 5, grey: 6, yellow: 7};
    const swatches = [...boardColours].sort((a, b) => (rank[a.id] ?? 8) - (rank[b.id] ?? 8));
    const ordered = [];
    // Run once through the body colours per round, rotating the name-band
    // colours each time. Start with the green and blue signature combination.
    for (let round = 0; round < swatches.length; round++) {
      for (const [i, body] of swatches.entries()) {
        const band = swatches[(i + round + 2) % swatches.length];
        const dog = byPair.get(body.hex + band.hex);
        if (dog) ordered.push(dog);
      }
    }
    return ordered;
  }
  const waveDesigns = buildWaveDesigns();
  const waveNames = new Map();
  let waveNameJob = Promise.resolve();
  let waveArcId = 0;

  function fittedWaveName(item) {
    if (waveNames.has(item.base)) return waveNames.get(item.base);
    // Fit each design once at the customizer's reference size. Moving,
    // resizing or recycling the two rows only scales the finished lettering.
    const job = waveNameJob.then(async () => {
      const board = document.createElement('div');
      board.className = 'board ts-wave-measure';
      board.setAttribute('aria-hidden', 'true');
      board.innerHTML = `<img class="board-bg" alt="" src="${escape(baseVariants[item.base].front)}"><svg class="board-name-svg"></svg>`;
      document.body.append(board);
      try {
        renderBoard(board, 'front', item.name, 'front', true, item.base);
        await centerNameInColourBand(board);
        const svg = board.querySelector('.board-name-svg');
        if (svg.dataset.bandFit !== 'inside') throw new Error('Unable to fit tag name: ' + item.name);
        return svg.cloneNode(true);
      } finally {
        colourBandResize.unobserve(board);
        board.remove();
      }
    });
    waveNames.set(item.base, job);
    waveNameJob = job.catch(() => waveNames.delete(item.base));
    return job;
  }

  function renderWaveTag(figure, design) {
    const item = waveDesigns[design];
    const base = baseVariants[item.base];
    const portrait = breedAvatar(item.key, item.color);
    figure.innerHTML = `<div class="board ts-wave-board">
      <img class="board-bg" alt="" draggable="false" src="${escape(base.front)}">
      <img class="board-dog" alt="" draggable="false" src="${escape(portrait)}">
    </div>`;
    const board = figure.firstElementChild;
    fitPetPortrait(board.querySelector('.board-dog'));
    fittedWaveName(item).then(template => {
      if (!board.isConnected) return;
      const svg = template.cloneNode(true);
      const id = 'wave-name-' + (++waveArcId);
      svg.querySelector('path').id = id;
      svg.querySelector('textPath').setAttribute('href', '#' + id);
      board.append(svg);
    }).catch(error => console.warn('Carousel name:', error));
  }
