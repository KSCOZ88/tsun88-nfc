(() => {
  'use strict';

  const source = document.getElementById('tsun-home-metadata');
  if (!source) return;
  const copy = JSON.parse(source.textContent);

  function syncMetadata() {
    const locale = document.documentElement.lang.startsWith('zh') ? 'zh-Hant' : 'en';
    const current = copy[locale];
    document.title = current.title;
    const values = [
      ['meta[name="description"]', current.description],
      ['meta[property="og:title"]', current.title],
      ['meta[property="og:description"]', current.description],
      ['meta[property="og:locale"]', current.locale],
      ['meta[name="twitter:title"]', current.title],
      ['meta[name="twitter:description"]', current.description],
    ];
    for (const [selector, value] of values) {
      document.querySelector(selector)?.setAttribute('content', value);
    }
  }

  window.addEventListener('tsun-language-change', syncMetadata);
  syncMetadata();
})();
