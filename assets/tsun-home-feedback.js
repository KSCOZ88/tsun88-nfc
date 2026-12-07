(() => {
  'use strict';
  const like = document.querySelector('#home-like');
  const open = document.querySelector('#home-notes');
  const dialog = document.querySelector('#feedback-dialog');
  if (!like || !open || !dialog) return;

  const form = document.querySelector('#feedback-form');
  const name = document.querySelector('#feedback-name');
  const note = document.querySelector('#feedback-text');
  const status = document.querySelector('#feedback-status');
  const close = document.querySelector('#feedback-close');
  const likeCount = document.querySelector('#like-count');
  const noteCount = document.querySelector('#note-count');
  const items = document.querySelector('#feedback-items');
  const labels = {
    en: { like: 'Like', liked: 'Liked', open: 'Leave a note', heading: 'Leave us a note',
      intro: 'Which tag caught your eye? We’d love to hear from you.',
      name: 'Pet’s name (optional)', note: 'Your note', post: 'Add note', notes: 'Your notes',
      preview: 'Preview · Only visible in this browser.', close: 'Close notes',
      added: 'Thanks for the note!', empty: 'Write a note first.' },
    zh: { like: '讚好', liked: '已讚好', open: '留句話', heading: '留句話給我們',
      intro: '最喜歡哪款狗牌？我們想聽聽你的想法。',
      name: '寵物名字（選填）', note: '你的留言', post: '送出留言', notes: '你的留言紀錄',
      preview: '預覽版 · 僅在此瀏覽器顯示。', close: '關閉留言',
      added: '多謝你的留言！', empty: '請先寫下留言。' }
  };
  const storageKey = '8tsun8.home-feedback.preview.v1';
  let liked = false;
  let notes = [];
  let submitted = false;

  function restore() {
    let data;
    try { data = JSON.parse(localStorage.getItem(storageKey)) || {}; }
    catch { return; }
    liked = data.liked === true;
    notes = Array.isArray(data.notes) ? data.notes.filter(item =>
      item && typeof item.name === 'string' && typeof item.text === 'string') : [];
  }
  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify({ liked, notes })); }
    catch { /* The current preview also works with browser storage disabled. */ }
  }
  function language() { return document.documentElement.lang.startsWith('zh') ? labels.zh : labels.en; }
  function render() {
    const copy = language();
    document.querySelectorAll('[data-feedback-label]').forEach(element => {
      const label = element.dataset.feedbackLabel;
      element.textContent = copy[label === 'like' && liked ? 'liked' : label];
    });
    like.setAttribute('aria-pressed', String(liked));
    likeCount.hidden = !liked;
    noteCount.textContent = String(notes.length);
    noteCount.hidden = notes.length === 0;
    close.setAttribute('aria-label', copy.close);
    status.textContent = submitted ? copy.added : '';
    const rows = notes.map(entry => {
      const row = document.createElement('li');
      if (entry.name) {
        const pet = document.createElement('strong');
        pet.textContent = entry.name;
        row.append(pet);
      }
      const message = document.createElement('p');
      message.textContent = entry.text;
      row.append(message);
      return row;
    });
    items.replaceChildren(...rows);
    document.querySelector('#feedback-list').hidden = !notes.length;
  }
  like.addEventListener('click', () => { liked = !liked; save(); render(); });
  open.addEventListener('click', () => {
    submitted = false;
    render();
    dialog.showModal();
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => open.focus({ preventScroll: true }));
  note.addEventListener('input', () => note.setCustomValidity(''));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const message = note.value.trim();
    if (!message) {
      note.setCustomValidity(language().empty);
      note.reportValidity();
      return;
    }
    notes.unshift({ name: name.value.trim(), text: message });
    save();
    form.reset();
    submitted = true;
    render();
    status.scrollIntoView({ block: 'nearest' });
  });
  window.addEventListener('tsun-language-change', () => { note.setCustomValidity(''); render(); });
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) { restore(); render(); }
  });
  restore();
  render();
})();
