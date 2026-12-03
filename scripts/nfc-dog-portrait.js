'use strict';
async function nfcDogPortrait(image) {
  const width = image.naturalWidth, height = image.naturalHeight;
  const sampleScale = Math.min(1, 512 / Math.max(width, height));
  const sample = document.createElement('canvas');
  sample.width = Math.max(1, Math.round(width * sampleScale));
  sample.height = Math.max(1, Math.round(height * sampleScale));
  const ctx = sample.getContext('2d', {willReadFrequently:true});
  ctx.drawImage(image, 0, 0, sample.width, sample.height);
  const pixels = ctx.getImageData(0, 0, sample.width, sample.height);
  const face = await new Promise(resolve => {
    let worker, timeout;
    function finish(result) {
      clearTimeout(timeout);
      worker?.terminate();
      resolve(result);
    }
    try {
      worker = new Worker('/assets/dog-face/worker.js');
      worker.onmessage = event => finish(event.data);
      worker.onerror = () => finish(null);
      timeout = setTimeout(() => finish(null), 6000);
      worker.postMessage(pixels, [pixels.data.buffer]);
    } catch { finish(null); }
  });
  let side = Math.max(width, height), cx = width / 2, cy = height / 2;
  if (face) {
    const sx = width / sample.width, sy = height / sample.height;
    side = Math.max(face.width * sx, face.height * sy) * 1.55;
    cx = (face.x + face.width / 2) * sx;
    cy = (face.y + face.height * 0.45) * sy;
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.max(1, Math.min(700, Math.round(side)));
  const output = canvas.getContext('2d');
  const scale = canvas.width / side;
  output.fillStyle = '#fff';
  output.fillRect(0, 0, canvas.width, canvas.height);
  output.drawImage(image, (side / 2 - cx) * scale, (side / 2 - cy) * scale, width * scale, height * scale);
  return canvas.toDataURL('image/jpeg', 0.8);
}
