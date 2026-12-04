// The master stores antialiased plate coverage in red and the two-colour
// junction at the foot of the eyelet in green. In the name band, green and
// blue encode the old and registered colour mix, respectively.
function registerPlatePixels(image, master, bareBoard = false) {
  const {width, height, data} = image;
  if (width !== 1416 || height !== 1660 || master.length !== data.length) {
    throw new Error('Unexpected production plate dimensions');
  }
  const offset = (x, y) => (y * width + x) * 4;
  const body = offset(708, 292);
  const band = offset(708, 80);
  if (data[body + 3] < 240 || data[band + 3] < 240 ||
      data[offset(708, 168) + 3] > 16 || data[offset(95, 700) + 3] < 128 ||
      data[offset(1320, 700) + 3] < 128 || data[offset(70, 700) + 3] > 16) {
    throw new Error('Production artwork does not match the plate template');
  }
  const bodyInk = data.slice(body, body + 3);
  const bandInk = data.slice(band, band + 3);
  let changed = false;
  for (let y = 0; y < height; y++) {
    for (let x = 0, i = offset(0, y); x < width; x++, i += 4) {
      const alpha = master[i];
      if (alpha && y < 282 && x >= 552 && x < 864) {
        const mix = master[i + 1] / 255;
        for (let c = 0; c < 3; c++) {
          const value = Math.round(bodyInk[c] + (bandInk[c] - bodyInk[c]) * mix);
          if (data[i + c] !== value) changed = true;
          data[i + c] = value;
        }
      } else if (alpha && y >= 1100 && y < 1410 &&
          (bareBoard || master[i + 1] !== master[i + 2] || (master[i + 2] > 0 && master[i + 2] < 255))) {
        // Only recolour the board itself. Overlaid lettering and accessories
        // are identified by their difference from the original board pigment.
        const originalMix = master[i + 1] / 255, targetMix = master[i + 2] / 255;
        let boardPixel = true;
        for (let c = 0; c < 3; c++) {
          const expected = bodyInk[c] + (bandInk[c] - bodyInk[c]) * originalMix;
          if (Math.abs(data[i + c] - expected) > 24) boardPixel = false;
        }
        if (bareBoard || boardPixel) {
          for (let c = 0; c < 3; c++) {
            const value = Math.round(bodyInk[c] + (bandInk[c] - bodyInk[c]) * targetMix);
            if (data[i + c] !== value) changed = true;
            data[i + c] = value;
          }
        }
      } else if (alpha && !data[i + 3]) {
        // A previously reduced archive can lack a pixel on the native edge.
        const inward = x < width / 2 ? 4 : -4;
        let sample = i;
        for (let n = 0; n < 8 && !data[sample + 3]; n++) sample += inward;
        const colour = data[sample + 3] ? data.subarray(sample, sample + 3) : (y > 1400 ? bandInk : bodyInk);
        data.set(colour, i);
      }
      if (data[i + 3] === alpha) continue;
      changed = true;
      data[i + 3] = alpha;
      if (!alpha) data.fill(0, i, i + 3);
    }
  }
  return changed;
}

if (typeof module !== 'undefined' && module.exports) module.exports = {registerPlatePixels};
