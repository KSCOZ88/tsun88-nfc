'use strict';
// jsfeat's browser build exports its API on window.
self.window = self;
importScripts('jsfeat-min.js');

// The cascade matches dog faces. Overlapping detections at adjacent scales
// must agree before a face can replace the uncropped composition.
self.onmessage = async ({data: pixels}) => {
  try {
    const response = await fetch('cascade.json');
    if (!response.ok) throw new Error('Dog face model unavailable');
    const cascade = await response.json();
    const {width, height} = pixels;
    const gray = new jsfeat.matrix_t(width, height, jsfeat.U8C1_t);
    jsfeat.imgproc.grayscale(pixels.data, width, height, gray);
    jsfeat.imgproc.equalize_histogram(gray, gray);
    const matches = [];
    // Resize the image pyramid so Haar rectangles retain their trained integer
    // geometry. Reject flat windows before grouping (e.g. studio backdrops).
    for (let scale = 1; Math.min(width, height) / scale > 40; scale *= 1.12) {
      const w = Math.floor(width / scale), h = Math.floor(height / scale);
      const level = scale === 1 ? gray : new jsfeat.matrix_t(w, h, jsfeat.U8C1_t);
      if (level !== gray) jsfeat.imgproc.resample(gray, level, w, h);
      const stride = w + 1;
      const sum = new Int32Array(stride * (h + 1));
      const squares = new Float64Array(sum.length);
      jsfeat.imgproc.compute_integral_image(level, sum, squares, null);
      const hits = jsfeat.haar.detect_single_scale(sum, squares, null, null, w, h, 1, cascade);
      for (const hit of hits) {
        const a = hit.y * stride + hit.x, b = a + 40, c = a + 40 * stride, d = c + 40;
        const mean = (sum[d] - sum[c] - sum[b] + sum[a]) / 1600;
        const variance = (squares[d] - squares[c] - squares[b] + squares[a]) / 1600 - mean * mean;
        if (variance > 144) matches.push({...hit, x:hit.x*scale, y:hit.y*scale, width:40*scale, height:40*scale});
      }
    }
    const faces = jsfeat.haar.group_rectangles(matches, 4);
    faces.sort((a, b) => b.neighbors - a.neighbors || b.width - a.width);
    self.postMessage(faces[0] || null);
  } catch {
    self.postMessage(null);
  }
};
