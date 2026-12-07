(() => {
  'use strict';
  const like = document.querySelector('#home-like');
  const open = document.querySelector('#home-notes');
  const dialog = document.querySelector('#feedback-dialog');
  if (!like || !open || !dialog) return;

  const form = dialog.querySelector('form');
  const name = form.querySelector('#feedback-name');
  const note = form.querySelector('#feedback-text');
  const fileInput = form.querySelector('#feedback-file');
  const pick = form.querySelector('#feedback-pick');
  const selected = form.querySelector('#feedback-selected');
  const thumbnail = form.querySelector('#feedback-thumbnail');
  const remove = form.querySelector('#feedback-remove');
  const submit = form.querySelector('[type=submit]');
  const error = dialog.querySelector('#feedback-error');
  const status = dialog.querySelector('#feedback-status');
  const close = dialog.querySelector('#feedback-close');
  const items = dialog.querySelector('#feedback-items');
  const labels = {
    en: { like: 'Like', liked: 'Liked', open: 'Photo or note', heading: 'Share a photo or note',
      intro: 'Show us your pet, tell us your favourite colour, or do both.',
      name: 'Pet’s name (optional)', note: 'Your note', post: 'Add to preview', notes: 'Your posts',
      preview: 'Preview · Only visible in this browser.', close: 'Close',
      pick: 'Add a pet photo', change: 'Choose another photo', remove: 'Remove photo',
      image: 'Pet photo', reading: 'Preparing photo…',
      added: 'Thanks for sharing!', empty: 'Add a photo or write a note first.',
      invalid: 'We couldn’t open this photo. Try a JPG, PNG or WebP.',
      full: 'This browser couldn’t save your post. Your draft is still here.' },
    zh: { like: '喜歡', liked: '已喜歡', open: '相片或留言', heading: '分享相片或留言',
      intro: '最鍾意邊款配色？可以留句話，亦可以分享一張毛孩相。',
      name: '寵物名字（選填）', note: '你的留言', post: '加入預覽', notes: '我的分享',
      preview: '預覽版 · 僅在此瀏覽器顯示。', close: '關閉',
      pick: '加入毛孩相片', change: '換一張相片', remove: '移除相片', image: '毛孩相片',
      reading: '正在處理相片…', added: '多謝你分享！', empty: '請先加入相片或寫下留言。',
      invalid: '未能開啟這張相片，請試用 JPG、PNG 或 WebP。',
      full: '瀏覽器暫時無法儲存，你的相片和留言仍在表格內。' }
  };
  const oldKey = '8tsun8.home-feedback.preview.v1';
  const postPrefix = '8tsun8.home-feedback.preview.post.';
  const likeKey = '8tsun8.home-feedback.preview.like';
  let liked = false;
  let entries = [];
  let photo = '';
  let reading = false;
  let statusKey = '';
  let errorKey = '';

  function restore() {
    try {
      const previous = JSON.parse(localStorage.getItem(oldKey)) || {};
      const currentLike = localStorage.getItem(likeKey);
      liked = currentLike === null ? previous.liked === true : currentLike === 'true';
      const posts = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(postPrefix)) continue;
        try {
          const entry = JSON.parse(localStorage.getItem(key));
          if (entry && typeof entry.text === 'string') posts.push(entry);
        } catch { /* An incomplete entry must not hide other posts. */ }
      }
      posts.sort((a, b) => b.created - a.created);
      const oldNotes = Array.isArray(previous.notes) ? previous.notes.filter(entry =>
        entry && typeof entry.text === 'string') : [];
      entries = posts.concat(oldNotes);
    } catch { /* Browser storage may be unavailable in private previews. */ }
  }
  function language() { return document.documentElement.lang.startsWith('zh') ? labels.zh : labels.en; }
  function renderControls() {
    const copy = language();
    document.querySelectorAll('[data-feedback-label]').forEach(element => {
      let key = element.dataset.feedbackLabel;
      if (key === 'like' && liked) key = 'liked';
      if (key === 'pick' && photo) key = 'change';
      element.textContent = copy[key];
    });
    like.setAttribute('aria-pressed', String(liked));
    close.setAttribute('aria-label', copy.close);
    pick.disabled = reading;
    submit.disabled = reading;
    selected.hidden = !photo;
    if (photo && thumbnail.getAttribute('src') !== photo) thumbnail.src = photo;
    if (!photo) thumbnail.removeAttribute('src');
    thumbnail.alt = copy.image;
    error.textContent = copy[errorKey] || '';
    status.textContent = reading ? copy.reading : copy[statusKey] || '';
  }
  function renderEntries() {
    const rows = entries.map(entry => {
      const row = document.createElement('li');
      if (entry.name) {
        const pet = document.createElement('strong');
        pet.textContent = entry.name;
        row.append(pet);
      }
      if (typeof entry.photo === 'string' && entry.photo.startsWith('data:image/jpeg;base64,')) {
        const image = document.createElement('img');
        image.loading = 'lazy';
        image.alt = entry.name || language().image;
        image.src = entry.photo;
        row.append(image);
      }
      if (entry.text) {
        const message = document.createElement('p');
        message.textContent = entry.text;
        row.append(message);
      }
      return row;
    });
    items.replaceChildren(...rows);
    document.querySelector('#feedback-list').hidden = !rows.length;
  }
  async function preparePhoto(file) {
    const source = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = source;
      await image.decode();
      const scale = Math.min(1, 1000 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const result = canvas.toDataURL('image/jpeg', 0.8);
      if (!result.startsWith('data:image/jpeg;base64,')) throw new Error('Image unavailable');
      return result;
    } finally { URL.revokeObjectURL(source); }
  }
  pick.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    reading = true;
    remove.disabled = true;
    errorKey = statusKey = '';
    renderControls();
    try { photo = await preparePhoto(file); }
    catch { errorKey = 'invalid'; }
    finally {
      reading = false;
      remove.disabled = false;
      fileInput.value = '';
      renderControls();
    }
  });
  remove.addEventListener('click', () => {
    photo = errorKey = statusKey = '';
    renderControls();
    pick.focus();
  });
  like.addEventListener('click', () => {
    liked = !liked;
    try { localStorage.setItem(likeKey, String(liked)); } catch { /* Keep the in-page toggle. */ }
    renderControls();
  });
  open.addEventListener('click', () => {
    statusKey = '';
    restore();
    renderControls();
    renderEntries();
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
  note.addEventListener('input', () => {
    if (errorKey === 'empty' || statusKey) { errorKey = statusKey = ''; renderControls(); }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (reading) return;
    const text = note.value.trim();
    statusKey = errorKey = '';
    if (!text && !photo) {
      errorKey = 'empty';
      renderControls();
      note.focus();
      return;
    }
    const entry = { name: name.value.trim(), text, photo, created: Date.now() };
    try { localStorage.setItem(postPrefix + crypto.randomUUID(), JSON.stringify(entry)); }
    catch { errorKey = 'full'; renderControls(); return; }
    entries.unshift(entry);
    form.reset();
    photo = '';
    statusKey = 'added';
    renderControls();
    renderEntries();
    status.scrollIntoView({ block: 'nearest' });
  });
  window.addEventListener('tsun-language-change', () => { renderControls(); renderEntries(); });
  window.addEventListener('storage', event => {
    if (!event.key || event.key === likeKey || event.key === oldKey || event.key.startsWith(postPrefix)) {
      restore(); renderControls(); renderEntries();
    }
  });
  restore();
  renderControls();
  renderEntries();
})();
