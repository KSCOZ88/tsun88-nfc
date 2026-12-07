  function renderWaveTag(figure, design) {
    const item = configs[design];
    const base = baseVariants[item.base];
    const portrait = breedAvatar(item.key, item.color);
    if (!base || !portrait) {
      figure.innerHTML = `<img alt="" draggable="false" src="${escape(waveArtwork[design])}">`;
      return;
    }

    const name = names[design];
    figure.innerHTML = `<div class="board ts-wave-board">
      <img class="board-bg" alt="" draggable="false" src="${escape(base.front)}">
      <img class="board-dog" alt="" draggable="false" src="${escape(portrait)}">
      <svg aria-hidden="true" viewBox="0 0 350 399">
        <path d="${name.d}" transform="${name.transform}" fill="${escape(base.nameColor)}"/>
      </svg>
    </div>`;
    // The builder sizes this same breed and coat against the logo and name band.
    fitPetPortrait(figure.querySelector('.board-dog'));
  }
