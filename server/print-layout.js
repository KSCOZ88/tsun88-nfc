'use strict';

const {PNG} = require('pngjs');
const {registerPlatePixels} = require('./register-plate-pixels');
const master = PNG.sync.read(Buffer.from(require('./print-assets/registered-plate.json'), 'base64'));
const {width, height} = master;

function readPrintImage(bytes) {
  if (bytes.length < 33) throw new Error('Invalid print image header');
  const w = bytes.readUInt32BE(16), h = bytes.readUInt32BE(20);
  if (!w || !h || w > 1800 || h > 1800) throw new Error('Invalid print image dimensions');
  return PNG.sync.read(bytes);
}

function nativePlate(image) {
  if (image.width === width && image.height === height) return image;
  // Older exports used the same scale with 24 fewer clear pixels at each
  // end. Upload compression could also have reduced either side separately.
  const nativeHeight = [height, 1612].find(h => Math.abs(image.height - image.width * h / width) <= 1);
  if (!nativeHeight) throw new Error('Unknown archived plate proportions');
  const result = new PNG({width, height, fill: true});
  const pad = (height - nativeHeight) / 2;
  for (let y = 0; y < nativeHeight; y++) {
    const row = Math.floor((y + 0.5) * image.height / nativeHeight) * image.width;
    for (let x = 0; x < width; x++) {
      const src = row + Math.floor((x + 0.5) * image.width / width);
      result.data.writeUInt32LE(image.data.readUInt32LE(src * 4), ((y + pad) * width + x) * 4);
    }
  }
  return result;
}

function registeredImage(bytes) {
  const source = readPrintImage(bytes);
  const image = nativePlate(source);
  if (image === source) {
    let i = 0;
    while (i < image.data.length && image.data[i + 3] === master.data[i]) i += 4;
    if (i === image.data.length) return {image, bytes};
  }
  const changed = registerPlatePixels(image, master.data);
  return {image, bytes: changed || image !== source ? PNG.sync.write(image, {deflateLevel: 9}) : bytes};
}

function registeredPrintSide(bytes) {
  return registeredImage(bytes).bytes;
}

function printSet(frontBytes, backBytes) {
  const front = registeredImage(frontBytes), back = registeredImage(backBytes);
  const gap = Math.round(width * 0.05);
  const combined = new PNG({width: width * 2 + gap, height, fill: true});
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4, mirror = (y * width + width - 1 - x) * 4;
      if (front.image.data[i + 3] !== master.data[i] || back.image.data[mirror + 3] !== master.data[i]) {
        throw new Error('Front and back plate outlines do not register');
      }
    }
  }
  PNG.bitblt(front.image, combined, 0, 0, width, height, 0, 0);
  PNG.bitblt(back.image, combined, 0, 0, width, height, width + gap, 0);
  return {front: front.bytes, back: back.bytes, combined: PNG.sync.write(combined, {deflateLevel: 9})};
}

function combinePrintSides(front, back) {
  return printSet(front, back).combined;
}

module.exports = {registeredPrintSide, printSet, combinePrintSides};
