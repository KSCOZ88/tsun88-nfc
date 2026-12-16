(function (root) {
  'use strict';

  const slugPattern = /^[a-f0-9]{12}$/i;
  const namedPattern = /^\/p\/[^/]+-([a-f0-9]{12})\/?$/i;
  const legacyPaths = new Set(['/lucky88.html', '/merchant-profile']);

  function nameSegment(value) {
    const label = String(value ?? '').normalize('NFKC').toLowerCase().trim()
      .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
      .replace(/^-+|-+$/g, '');
    return [...label].slice(0, 24).join('').replace(/-+$/g, '');
  }

  function namedPath(slug, petName, ownerName) {
    if (typeof slug !== 'string' || !slugPattern.test(slug)) return null;
    const names = [nameSegment(petName) || 'pet', nameSegment(ownerName)].filter(Boolean);
    return '/p/' + encodeURIComponent(names.join('-')) + '-' + slug.toUpperCase();
  }

  function readSlug(url) {
    const named = url.pathname.match(namedPattern);
    const slug = named?.[1] ?? (legacyPaths.has(url.pathname) ? url.searchParams.get('p') : null);
    return slug && slugPattern.test(slug) ? slug.toUpperCase() : null;
  }

  // Only an explicit owner/receipt click can create this one-use handoff.
  // Keep the public link clean for QR codes, copying and sharing.
  const ownerKey = 'tsun.owner.view.';
  function openOwnerView(event) {
    if (event.defaultPrevented || event.button > 1) return;
    const link = event.currentTarget;
    const target = new URL(link.href);
    const slug = readSlug(target);
    if (!slug || target.pathname === '/merchant-profile') return;
    if (target.origin !== location.origin) {
      const shop = ['https://www.8tsun8.com', 'https://8tsun8.com'];
      if (!shop.includes(location.origin) || !shop.includes(target.origin)) return;
      target.host = location.host;
    }
    let key;
    try {
      const nonce = crypto.randomUUID();
      key = ownerKey + nonce;
      localStorage.setItem(key, JSON.stringify({slug, expires: Date.now() + 90000}));
      target.hash = 'owner-view-' + nonce;
    } catch {
      // Never silently open a public scan when browser storage is blocked.
      if (!window.confirm(document.documentElement.lang.startsWith('zh')
        ? '無法靜默預覽。開啟公開檔案可能寄出掃描通知，仍要繼續嗎？'
        : 'Preview is unavailable. Opening the public profile may send a scan alert. Continue?')) event.preventDefault();
      return;
    }
    const original = link.href;
    link.href = target.href;
    setTimeout(() => { if (link.href === target.href) link.href = original; }, 0);
    setTimeout(() => { try { localStorage.removeItem(key); } catch {} }, 90000);
  }

  function bindOwnerView(link) {
    link.addEventListener('click', openOwnerView);
    link.addEventListener('auxclick', openOwnerView);
  }

  function ownerViewSlug() {
    const url = new URL(location.href);
    const slug = readSlug(url);
    if (!slug) return null;
    const match = /^#owner-view-([a-f0-9-]{36})$/i.exec(url.hash);
    if (!match) {
      // A reload of the same preview keeps its own history entry. A new scan
      // has a fresh entry even when it uses this tab and the same public URL.
      return history.state?.ownerView === slug &&
        window.performance?.getEntriesByType?.('navigation')[0]?.type === 'reload' ? slug : null;
    }
    let valid = false;
    try {
      const key = ownerKey + match[1];
      const token = JSON.parse(localStorage.getItem(key));
      localStorage.removeItem(key);
      valid = token?.slug === slug && token.expires > Date.now();
    } catch {}
    url.hash = '';
    try { history.replaceState({...history.state, ownerView: valid ? slug : null}, '', url.href); } catch {}
    return valid ? slug : null;
  }

  const profileUrl = Object.freeze({namedPath, readSlug, bindOwnerView, ownerViewSlug});
  if (typeof module !== 'undefined' && module.exports) module.exports = profileUrl;
  else root.TsunProfileUrl = profileUrl;
})(globalThis);
