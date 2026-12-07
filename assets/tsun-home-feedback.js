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
  const submit = form.querySelector('[type=submit]');
  const error = dialog.querySelector('#feedback-error');
  const status = dialog.querySelector('#feedback-status');
  const close = dialog.querySelector('#feedback-close');
  const items = dialog.querySelector('#feedback-items');
  const history = dialog.querySelector('#feedback-list');
  const labels = {
    en: { like: 'Like', liked: 'Liked', open: 'Photo or note', heading: 'Share a photo or note',
      prompt: 'We’d love to hear what you think. Your feedback means a lot to us.',
      name: 'Pet’s name (optional)', note: 'Your note', post: 'Send to 8TSUN8', notes: 'My notes and likes',
      preview: 'Only you and 8TSUN8 can read your notes.', more: 'Load more', legacy: 'Earlier posts saved on this browser', close: 'Close',
      pick: 'Upload a photo', selected: 'One photo selected',
      image: 'Pet photo', reading: 'Preparing photo…',
      added: 'Thanks for sharing!', empty: 'Add a photo or write a note first.',
      invalid: 'We couldn’t open this photo. Try a JPG, PNG or WebP.',
      full: 'Could not send. Your draft is still here. Try again.' },
    zh: { like: '喜歡', liked: '已喜歡', open: '相片或留言', heading: '分享相片或留言',
      prompt: '留下你的意見吧，每一句對我們都很重要喔。',
      name: '寵物名字（選填）', note: '你的留言', post: '傳送給 8TSUN8', notes: '我的留言與讚好',
      preview: '只有你和 8TSUN8 商家可以查看留言。', more: '載入更多', legacy: '先前只儲存在此瀏覽器的分享', close: '關閉',
      pick: '上傳相片', selected: '已選擇一張相片', image: '毛孩相片',
      reading: '正在處理相片…', added: '多謝你分享！', empty: '請先加入相片或寫下留言。',
      invalid: '未能開啟這張相片，請試用 JPG、PNG 或 WebP。',
      full: '暫時未能傳送，內容仍保留在表格內，請重試。' }
  };
  const oldKey = '8tsun8.home-feedback.preview.v1';
  const postPrefix = '8tsun8.home-feedback.preview.post.';
  let credential;
  function visitor() {
    if (credential) return credential;
    const key='8tsun8.feedback.visitor';
    let saved=localStorage.getItem(key);
    if (!saved) {saved=crypto.randomUUID();localStorage.setItem(key,saved);}
    credential=saved;return saved;
  }
  const api='/api/order-email?feedback=1';
  async function request(query='',body) {
    let id;
    try {id=visitor();} catch {if(body || query)throw Error('storage');}
    const options={headers:id?{'X-Feedback-Visitor':id}:{}};
    if(body) {options.method='POST';options.headers['Content-Type']='application/json';options.body=JSON.stringify(body);}
    const response=await fetch(api+query,options);
    if(!response.ok) throw Error('unavailable');
    return response.json();
  }
  let total=null, saving=false, likeBusy=false, revision=0, historyRequest=0, next=null;
  let historyRows=[],historyMessage='',postId='',postSignature='';
  const homeStatus=document.querySelector('#feedback-home-status');
  const more=document.querySelector('#feedback-more');
  const english=()=>language()===labels.en;
  function showHomeStatus(en,zh) {
    homeStatus.hidden=!en;homeStatus.textContent=english()?en:zh;
  }
  function applySummary(data) {liked=data.liked;total=data.total;renderControls();}
  async function refresh() {
    if(likeBusy)return;
    const version=++revision;
    try {const data=await request();if(version===revision){applySummary(data);showHomeStatus('','');}}
    catch {if(version===revision)showHomeStatus('Could not refresh likes.','暫時未能更新讚好數。');}
  }
  function displayHistory() {
    window.TsunFeedbackHistory(items,historyRows,english(),async row=>(await request('&photo='+row.id)).photo);
    document.querySelector('#feedback-history-status').textContent=historyMessage;
    more.hidden=!next;
  }
  async function loadHistory(append=false) {
    const version=++historyRequest;
    if(!append){historyRows=[];next=null;}
    more.disabled=true;historyMessage=english()?'Loading…':'載入中…';displayHistory();
    try {
      const data=await request('&history=1'+(append?'&before='+next:''));
      if(version!==historyRequest)return;
      historyRows=append?historyRows.concat(data.items):data.items;next=data.next;
      historyMessage=historyRows.length?'':english()?'No activity yet.':'暫時沒有留言或讚好記錄。';
    } catch {if(version===historyRequest)historyMessage=english()?'Could not load activity. Reopen to retry.':'暫時未能載入，請重新展開重試。';}
    finally {if(version===historyRequest){more.disabled=false;displayHistory();}}
  }
  more.onclick=()=>loadHistory(true);
  let liked = false;
  let entries = [], legacyLike=false;
  let photo = '';
  let reading = false;
  let statusKey = '';
  let errorKey = '';

  function restore() {
    try {
      const previous = JSON.parse(localStorage.getItem(oldKey)) || {};

      const savedLike=localStorage.getItem('8tsun8.home-feedback.preview.like');
      legacyLike=savedLike===null?previous.liked===true:savedLike==='true';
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
      if (key === 'pick' && photo) key = 'selected';
      element.textContent = copy[key];
    });
    like.setAttribute('aria-pressed', String(liked));
    close.setAttribute('aria-label', copy.close);
    pick.disabled = reading;
    submit.disabled = reading || saving;
    like.disabled=likeBusy || total===null;
    document.querySelector('#feedback-total').textContent=total===null?'…':String(total);
    const totalText=total===null?'':english()?total+' site likes':'全站讚好 '+total;
    like.setAttribute('aria-label',(liked?copy.liked:copy.like)+' · '+totalText);
    document.querySelector('#feedback-dialog-total').textContent=totalText;
    note.placeholder = copy.prompt;
    error.textContent = copy[errorKey] || '';
    status.textContent = reading ? copy.reading : copy[statusKey] || '';
  }
  function renderEntries() {
    const legacy=document.querySelector('#feedback-legacy');
    legacy.hidden=!entries.length && !legacyLike;
    if (!history.open) {
      legacy.querySelector('ul').replaceChildren();
      return;
    }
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
      const send=document.createElement('button');
      send.type='button';send.textContent=english()?'Use in a new note':'用這則內容另發留言';
      send.onclick=()=>{
        if(saving || name.value || note.value || photo)return;
        name.value=entry.name || '';note.value=entry.text;photo=entry.photo || '';renderControls();note.focus();
      };
      if(!name.value && !note.value && !photo)row.append(send);
      return row;
    });
    if(legacyLike){const row=document.createElement('li');row.textContent=english()?'Previously liked on this browser':'曾在此瀏覽器按讚';rows.push(row);}
    legacy.querySelector('ul').replaceChildren(...rows);
  }
  history.addEventListener('toggle',()=>{renderEntries();if(history.open)loadHistory();});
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
      if (result.length>1500000 || !result.startsWith('data:image/jpeg;base64,')) throw new Error('Image unavailable');
      return result;
    } finally { URL.revokeObjectURL(source); }
  }
  pick.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    reading = true;
    errorKey = statusKey = '';
    renderControls();
    try { photo = await preparePhoto(file); }
    catch { errorKey = 'invalid'; }
    finally {
      reading = false;
      fileInput.value = '';
      renderControls();
    }
  });
  like.addEventListener('click', async()=>{
    if(likeBusy || total===null)return;
    ++revision;likeBusy=true;renderControls();
    try {
      applySummary(await request('',{action:'like',liked:!liked}));
      showHomeStatus('','');
      if(history.open)loadHistory();
    } catch {showHomeStatus('Could not save your like. Try again.','未能儲存讚好，請重試。');}
    finally {likeBusy=false;renderControls();}
  });
  open.addEventListener('click', () => {
    statusKey = '';
    history.open = false;
    restore();
    renderControls();
    renderEntries();
    dialog.showModal();refresh();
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
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (reading || saving) return;
    const text = note.value.trim();
    statusKey = errorKey = '';
    if (!text && !photo) {
      errorKey = 'empty';
      renderControls();
      note.focus();
      return;
    }
    const body={action:'note',name:name.value.trim(),message:text,photo};
    const signature=JSON.stringify(body);
    if(signature!==postSignature){postId=crypto.randomUUID();postSignature=signature;}
    saving=true;renderControls();form.inert=true;
    try {await request('',{...body,id:postId});}
    catch {errorKey='full';return;}
    finally {saving=false;form.inert=false;renderControls();}
    postSignature='';
    history.open = false;
    form.reset();
    photo = '';
    statusKey = 'added';
    renderControls();
    renderEntries();
    status.scrollIntoView({ block: 'nearest' });
  });
  window.addEventListener('tsun-language-change',()=>{renderControls();renderEntries();if(history.open)loadHistory();});
  function updateVisible() {
    if (!document.hidden && (dialog.open || like.getClientRects().length)) refresh();
  }
  window.addEventListener('focus',updateVisible);
  document.addEventListener('visibilitychange',updateVisible);
  setInterval(updateVisible,60000);
  restore();renderControls();refresh();
})();
