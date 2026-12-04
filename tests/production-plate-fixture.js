'use strict';
const {PNG} = require('pngjs');
const plateMaster = PNG.sync.read(Buffer.from(require('../server/print-assets/registered-plate.json'), 'base64'));
function plateFixture(colour) {
  const image = new PNG({width: plateMaster.width, height: plateMaster.height});
  for (let i = 0; i < image.data.length; i += 4) {
    image.data[i] = colour;
    image.data[i + 3] = plateMaster.data[i];
  }
  return PNG.sync.write(image);
}
module.exports = {plateFixture};
