(function () {
  'use strict';
  if (window.TsunPhotoCrop) return;

  const MAX_FILE_BYTES = 20 * 1024 * 1024;
  const MAX_SOURCE_SIDE = 1600;
  const OUTPUT_SIDE = 700;
  const MAX_ZOOM = 4;
  const cache = new Map();
  let active = null;

  const messages = {
    en: {
      title: 'Adjust pet photo',
      help: 'Drag to move your photo. Pinch or use the slider to resize it.',
      note: 'The circle shows how your pet photo will appear.',
      position: 'Photo position. Drag to move, or use the arrow keys. Press Home to reset.',
      size: 'Photo size', smaller: 'Make photo smaller', larger: 'Make photo larger',
      reset: 'Reset', cancel: 'Cancel', apply: 'Use photo',
      loading: 'Loading photo…', saving: 'Preparing photo…',
      format: 'Please choose a JPG, PNG, WebP or another supported photo file.',
      large: 'Please choose a photo smaller than 20 MB.',
      unreadable: 'This photo could not be opened. Please try a JPG or PNG photo.',
      export: 'This photo could not be saved. Please choose the photo again.'
    },
    'zh-Hant': {
      title: '調整寵物照片',
      help: '拖動照片調整位置，雙指縮放或使用滑桿調整大小。',
      note: '圓框內就是寵物照片的顯示範圍。',
      position: '照片位置。拖動或使用方向鍵移動照片，按 Home 重設。',
      size: '照片大小', smaller: '縮小照片', larger: '放大照片',
      reset: '重設', cancel: '取消', apply: '使用照片',
      loading: '正在載入照片…', saving: '正在處理照片…',
      format: '請選擇 JPG、PNG、WebP 或其他支援的照片格式。',
      large: '請選擇小於 20 MB 的照片。',
      unreadable: '無法開啟這張照片，請改用 JPG 或 PNG 照片。',
      export: '未能儲存這張照片，請重新選擇照片。'
    }
  };

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function cancelledError() {
    return new DOMException('Photo adjustment cancelled', 'AbortError');
  }

  function lockBackgroundScroll() {
    const root = document.documentElement;
    const body = document.body;
    const left = window.scrollX, top = window.scrollY;
    const styles = [
      [root, ['overflow', 'scroll-behavior']],
      [body, ['overflow', 'position', 'top', 'left', 'width', 'box-sizing', 'padding-right']]
    ].map(([element, properties]) => [element, properties.map(name => ({
      name, value: element.style.getPropertyValue(name), priority: element.style.getPropertyPriority(name)
    }))]);
    const gutter = Math.max(0, window.innerWidth - root.clientWidth);
    const padding = parseFloat(getComputedStyle(body).paddingRight) || 0;
    root.style.setProperty('overflow', 'hidden');
    root.style.setProperty('scroll-behavior', 'auto');
    body.style.setProperty('overflow', 'hidden');
    body.style.setProperty('position', 'fixed');
    body.style.setProperty('top', -top + 'px');
    body.style.setProperty('left', -left + 'px');
    body.style.setProperty('width', '100%');
    body.style.setProperty('box-sizing', 'border-box');
    if (gutter) body.style.setProperty('padding-right', padding + gutter + 'px');
    let released = false;
    return () => {
      if (released) return;
      released = true;
      for (const [element, properties] of styles) {
        for (const property of properties) {
          // Restore scroll behaviour only after the original position has
          // returned, so a site's smooth-scroll rule cannot animate it.
          if (element === root && property.name === 'scroll-behavior') continue;
          if (property.value) element.style.setProperty(property.name, property.value, property.priority);
          else element.style.removeProperty(property.name);
        }
      }
      window.scrollTo(left, top);
      const behaviour = styles[0][1].find(property => property.name === 'scroll-behavior');
      if (behaviour.value) root.style.setProperty(behaviour.name, behaviour.value, behaviour.priority);
      else root.style.removeProperty(behaviour.name);
    };
  }

  function loadImage(url, signal, text) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.decoding = 'async';
      let timer;
      let complete = false;
      const finish = (error) => {
        if (complete) return;
        complete = true;
        clearTimeout(timer);
        image.onload = image.onerror = null;
        signal.removeEventListener('abort', abort);
        if (error) reject(error);
        else resolve(image);
      };
      const abort = () => {
        image.removeAttribute('src');
        finish(cancelledError());
      };
      if (signal.aborted) return abort();
      signal.addEventListener('abort', abort, {once: true});
      image.onload = () => finish(image.naturalWidth ? null : new Error(text.unreadable));
      image.onerror = () => finish(new Error(text.unreadable));
      timer = setTimeout(() => {
        image.removeAttribute('src');
        finish(new Error(text.unreadable));
      }, 20000);
      image.src = url;
    });
  }

  async function prepareSource(source, signal, text) {
    const isImage = source instanceof HTMLImageElement;
    const key = typeof source === 'string' ? source : isImage ? (source.currentSrc || source.src) : '';
    if (key && cache.has(key)) {
      const saved = cache.get(key);
      cache.delete(key);
      cache.set(key, saved);
      return {image: saved.image, view: {...saved.view}};
    }

    let image;
    let objectUrl;
    try {
      if (source instanceof Blob) {
        if (source.size > MAX_FILE_BYTES) throw new Error(text.large);
        const type = source.type.toLowerCase();
        const name = typeof source.name === 'string' ? source.name : '';
        if ((type && (!type.startsWith('image/') || type === 'image/svg+xml')) ||
            (!type && !/\.(?:jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(name))) {
          throw new Error(text.format);
        }
        objectUrl = URL.createObjectURL(source);
        image = await loadImage(objectUrl, signal, text);
      } else if (isImage) {
        if (!source.complete || !source.naturalWidth || !source.naturalHeight) throw new Error(text.unreadable);
        image = source;
      } else if (typeof source === 'string') {
        if (source.length > Math.ceil(MAX_FILE_BYTES * 4 / 3) + 100) throw new Error(text.large);
        if (!/^data:image\/(?:jpeg|jpg|png|webp|gif|bmp|avif|heic|heif);base64,[A-Za-z0-9+/=]+$/i.test(source)) {
          throw new Error(text.format);
        }
        image = await loadImage(source, signal, text);
      } else {
        throw new Error(text.format);
      }
      if (signal.aborted) throw cancelledError();
      const width = image.naturalWidth, height = image.naturalHeight;
      if (!width || !height || width * height > 100000000) throw new Error(text.unreadable);
      const ratio = Math.min(1, MAX_SOURCE_SIDE / Math.max(width, height));
      const sampled = document.createElement('canvas');
      sampled.width = Math.max(1, Math.round(width * ratio));
      sampled.height = Math.max(1, Math.round(height * ratio));
      const context = sampled.getContext('2d');
      if (!context) throw new Error(text.unreadable);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.fillStyle = '#fff';
      context.fillRect(0, 0, sampled.width, sampled.height);
      context.drawImage(image, 0, 0, sampled.width, sampled.height);
      return {image: sampled, view: {x: sampled.width / 2, y: sampled.height / 2, zoom: 1}};
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  }

  function cancel() {
    if (active) active.finish(null);
  }

  function edit(source, options) {
    cancel();
    const locale = options && options.locale || document.documentElement.lang || 'en';
    const text = messages[/^zh/i.test(locale) ? 'zh-Hant' : 'en'];
    return new Promise((resolve, reject) => {
      const previousFocus = document.activeElement;
      const controller = new AbortController();
      const dialog = document.createElement('dialog');
      dialog.id = 'tsunPhotoCropDialog';
      dialog.className = 'tsun-photo-crop-dialog';
      dialog.setAttribute('aria-labelledby', 'tsunPhotoCropTitle');
      dialog.setAttribute('aria-describedby', 'tsunPhotoCropHelp');
      dialog.setAttribute('lang', /^zh/i.test(locale) ? 'zh-Hant' : 'en');
      dialog.setAttribute('translate', 'no');
      dialog.innerHTML = '<div class="tsun-photo-crop-scroll">' +
        '<h2 id="tsunPhotoCropTitle"></h2><p id="tsunPhotoCropHelp"></p>' +
        '<div id="tsunPhotoCropViewport" role="group" tabindex="0" aria-describedby="tsunPhotoCropHelp">' +
          '<canvas aria-hidden="true"></canvas><div class="tsun-photo-crop-mask" aria-hidden="true"></div>' +
        '</div><p class="tsun-photo-crop-note"></p>' +
        '<div class="tsun-photo-crop-zoom-label"><label for="tsunPhotoCropZoom"></label>' +
          '<output for="tsunPhotoCropZoom">100%</output></div>' +
        '<div class="tsun-photo-crop-zoom-controls">' +
          '<button type="button" data-photo-crop="zoom-out" disabled>−</button>' +
          '<input id="tsunPhotoCropZoom" type="range" min="1" max="4" step="0.01" value="1" disabled>' +
          '<button type="button" data-photo-crop="zoom-in" disabled>+</button>' +
        '</div><button type="button" data-photo-crop="reset" disabled></button>' +
        '<p id="tsunPhotoCropStatus" role="status" aria-live="polite"></p></div>' +
        '<div class="tsun-photo-crop-actions"><button type="button" data-photo-crop="cancel"></button>' +
          '<button type="button" data-photo-crop="apply" disabled></button></div>';

      const element = selector => dialog.querySelector(selector);
      const frame = element('#tsunPhotoCropViewport');
      const canvas = element('canvas');
      const zoomInput = element('#tsunPhotoCropZoom');
      const zoomOutput = element('output');
      const status = element('#tsunPhotoCropStatus');
      const smaller = element('[data-photo-crop="zoom-out"]');
      const larger = element('[data-photo-crop="zoom-in"]');
      const reset = element('[data-photo-crop="reset"]');
      const cancelButton = element('[data-photo-crop="cancel"]');
      const applyButton = element('[data-photo-crop="apply"]');
      element('#tsunPhotoCropTitle').textContent = text.title;
      element('#tsunPhotoCropHelp').textContent = text.help;
      element('.tsun-photo-crop-note').textContent = text.note;
      element('label').textContent = text.size;
      frame.setAttribute('aria-label', text.position);
      smaller.setAttribute('aria-label', text.smaller);
      larger.setAttribute('aria-label', text.larger);
      reset.textContent = text.reset;
      cancelButton.textContent = text.cancel;
      applyButton.textContent = text.apply;
      status.textContent = text.loading;

      let image = null, view = null, gesture = null, observer = null, unlockScroll = null;
      let exporting = false;
      const pointers = new Map();
      const session = {
        done: false,
        finish(result, error) {
          if (session.done) return;
          session.done = true;
          controller.abort();
          if (observer) observer.disconnect();
          pointers.clear();
          if (dialog.open) dialog.close();
          dialog.remove();
          if (unlockScroll) unlockScroll();
          if (active === session) active = null;
          if (previousFocus && previousFocus.isConnected && previousFocus.getClientRects().length && typeof previousFocus.focus === 'function') {
            previousFocus.focus({preventScroll: true});
          }
          if (error) reject(error);
          else resolve(result);
        }
      };
      active = session;
      const listen = (target, name, handler, extra) => target.addEventListener(name, handler, {...extra, signal: controller.signal});
      const size = () => frame.getBoundingClientRect().width;
      const scale = () => size() / Math.min(image.width, image.height) * view.zoom;

      function bound() {
        view.zoom = clamp(view.zoom, 1, MAX_ZOOM);
        const half = Math.min(image.width, image.height) / view.zoom / 2;
        view.x = clamp(view.x, half, image.width - half);
        view.y = clamp(view.y, half, image.height - half);
      }

      function paint() {
        if (!image || session.done) return;
        bound();
        const side = size();
        if (!side) return;
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        const pixels = Math.max(1, Math.round(side * pixelRatio));
        if (canvas.width !== pixels || canvas.height !== pixels) canvas.width = canvas.height = pixels;
        const context = canvas.getContext('2d');
        context.setTransform(pixels / side, 0, 0, pixels / side, 0, 0);
        context.fillStyle = '#fff';
        context.fillRect(0, 0, side, side);
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        const factor = scale();
        context.drawImage(image, side / 2 - view.x * factor, side / 2 - view.y * factor, image.width * factor, image.height * factor);
        const percentage = Math.round(view.zoom * 100) + '%';
        zoomInput.value = view.zoom.toFixed(2);
        zoomInput.setAttribute('aria-valuetext', percentage);
        zoomOutput.textContent = percentage;
        smaller.disabled = exporting || view.zoom <= 1;
        larger.disabled = exporting || view.zoom >= MAX_ZOOM;
      }

      function changeZoom(next, point) {
        if (!image || exporting) return;
        const half = size() / 2;
        const anchor = point || {x: half, y: half};
        const oldScale = scale();
        const anchorX = view.x + (anchor.x - half) / oldScale;
        const anchorY = view.y + (anchor.y - half) / oldScale;
        view.zoom = clamp(next, 1, MAX_ZOOM);
        const newScale = scale();
        view.x = anchorX - (anchor.x - half) / newScale;
        view.y = anchorY - (anchor.y - half) / newScale;
        paint();
      }

      function resetView() {
        if (!image || exporting) return;
        view = {x: image.width / 2, y: image.height / 2, zoom: 1};
        paint();
      }

      function pointerPoint(event) {
        const rect = frame.getBoundingClientRect();
        return {x: event.clientX - rect.left, y: event.clientY - rect.top};
      }

      function restartGesture() {
        const points = Array.from(pointers.values()).slice(0, 2);
        gesture = points.length ? {points, view: {...view}} : null;
        frame.classList.toggle('is-dragging', !!points.length);
      }

      listen(frame, 'pointerdown', event => {
        if (!image || exporting || (event.pointerType === 'mouse' && event.button !== 0)) return;
        event.preventDefault();
        frame.focus({preventScroll: true});
        frame.setPointerCapture(event.pointerId);
        pointers.set(event.pointerId, pointerPoint(event));
        restartGesture();
      });
      listen(frame, 'pointermove', event => {
        if (!image || exporting || !pointers.has(event.pointerId)) return;
        event.preventDefault();
        pointers.set(event.pointerId, pointerPoint(event));
        const points = Array.from(pointers.values()).slice(0, 2);
        if (!gesture || gesture.points.length !== points.length) return restartGesture();
        const old = gesture.view;
        const half = size() / 2;
        const baseScale = size() / Math.min(image.width, image.height) * old.zoom;
        if (points.length === 1) {
          view.x = old.x - (points[0].x - gesture.points[0].x) / baseScale;
          view.y = old.y - (points[0].y - gesture.points[0].y) / baseScale;
        } else {
          const midpoint = pair => ({x: (pair[0].x + pair[1].x) / 2, y: (pair[0].y + pair[1].y) / 2});
          const distance = pair => Math.hypot(pair[0].x - pair[1].x, pair[0].y - pair[1].y);
          const before = midpoint(gesture.points), after = midpoint(points);
          view.zoom = clamp(old.zoom * distance(points) / Math.max(1, distance(gesture.points)), 1, MAX_ZOOM);
          const newScale = scale();
          view.x = old.x + (before.x - half) / baseScale - (after.x - half) / newScale;
          view.y = old.y + (before.y - half) / baseScale - (after.y - half) / newScale;
        }
        paint();
      });
      function stopPointer(event) {
        if (!pointers.has(event.pointerId)) return;
        pointers.delete(event.pointerId);
        if (frame.hasPointerCapture(event.pointerId)) frame.releasePointerCapture(event.pointerId);
        restartGesture();
      }
      listen(frame, 'pointerup', stopPointer);
      listen(frame, 'pointercancel', stopPointer);
      listen(frame, 'lostpointercapture', stopPointer);
      listen(frame, 'wheel', event => {
        if (!image || exporting) return;
        event.preventDefault();
        changeZoom(view.zoom * Math.exp(-event.deltaY * 0.0015), pointerPoint(event));
      }, {passive: false});
      listen(frame, 'keydown', event => {
        if (!image || exporting) return;
        if (event.key === 'Home') {
          event.preventDefault(); resetView(); return;
        }
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        const step = (event.shiftKey ? 24 : 8) / scale();
        if (event.key === 'ArrowLeft') view.x += step;
        if (event.key === 'ArrowRight') view.x -= step;
        if (event.key === 'ArrowUp') view.y += step;
        if (event.key === 'ArrowDown') view.y -= step;
        paint();
      });
      listen(zoomInput, 'input', () => changeZoom(Number(zoomInput.value)));
      listen(smaller, 'click', () => changeZoom(view.zoom - 0.15));
      listen(larger, 'click', () => changeZoom(view.zoom + 0.15));
      listen(reset, 'click', resetView);
      listen(cancelButton, 'click', () => session.finish(null));
      listen(dialog, 'cancel', event => { event.preventDefault(); session.finish(null); });
      listen(dialog, 'close', () => session.finish(null));
      listen(applyButton, 'click', async () => {
        if (!image || exporting) return;
        exporting = true;
        zoomInput.disabled = reset.disabled = applyButton.disabled = true;
        status.textContent = text.saving;
        paint();
        await new Promise(requestAnimationFrame);
        if (session.done) return;
        try {
          bound();
          const output = document.createElement('canvas');
          output.width = output.height = OUTPUT_SIDE;
          const context = output.getContext('2d');
          if (!context) throw new Error(text.export);
          context.fillStyle = '#fff';
          context.fillRect(0, 0, OUTPUT_SIDE, OUTPUT_SIDE);
          context.imageSmoothingEnabled = true;
          context.imageSmoothingQuality = 'high';
          const side = Math.min(image.width, image.height) / view.zoom;
          context.drawImage(image, view.x - side / 2, view.y - side / 2, side, side, 0, 0, OUTPUT_SIDE, OUTPUT_SIDE);
          const result = output.toDataURL('image/jpeg', 0.85);
          if (!result.startsWith('data:image/jpeg;base64,')) throw new Error(text.export);
          cache.delete(result);
          cache.set(result, {image, view: {...view}});
          while (cache.size > 3) cache.delete(cache.keys().next().value);
          session.finish(result);
        } catch {
          session.finish(null, new Error(text.export));
        }
      });

      try {
        unlockScroll = lockBackgroundScroll();
        document.body.appendChild(dialog);
        dialog.showModal();
        cancelButton.focus({preventScroll: true});
        if (typeof ResizeObserver === 'function') {
          observer = new ResizeObserver(() => { if (image) { restartGesture(); paint(); } });
          observer.observe(frame);
        } else {
          listen(window, 'resize', paint);
        }
      } catch {
        session.finish(null, new Error(text.unreadable));
        return;
      }
      prepareSource(source, controller.signal, text).then(prepared => {
        if (session.done) return;
        image = prepared.image;
        view = prepared.view;
        zoomInput.disabled = reset.disabled = applyButton.disabled = false;
        status.textContent = '';
        paint();
        if (document.activeElement === cancelButton || document.activeElement === dialog) frame.focus({preventScroll: true});
      }).catch(error => {
        if (!session.done) session.finish(null, error instanceof Error ? error : new Error(text.unreadable));
      });
    });
  }

  window.TsunPhotoCrop = Object.freeze({edit, cancel});
}());
