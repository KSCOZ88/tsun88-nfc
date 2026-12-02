'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const {PNG} = require('pngjs');

test('board artwork, NFC storage and the picker support the same 63 colour pairs', () => {
  const page = fs.readFileSync('index.html', 'utf8');
  const palettes = JSON.parse(page.match(/  const palettes=(\{[^\n]+\});/)[1]);
  const colours = new Set(Object.values(palettes).map(p => p.primary));
  const pairs = new Set(Object.values(palettes).map(p => p.primary + p.accent));
  assert.equal(colours.size, 8);
  assert.equal(pairs.size, 63);
  for (const upper of colours) {
    for (const lower of colours) {
      assert.equal(pairs.has(upper + lower), !(upper === '#ffffff' && lower === '#ffffff'));
    }
  }

  const sql = fs.readFileSync('db/supabase-independent-board-colours.sql', 'utf8');
  const stored = [...sql.matchAll(/'(mix-[a-z]+-[a-z]+)'/g)].map(m => m[1]);
  assert.deepEqual(stored.sort(), Object.keys(palettes).filter(key => key.startsWith('mix-')).sort());

  for (const key of [...stored, 'grey2', 'grey3', 'grey4', 'grey5', 'grey6', 'grey7']) {
    const {primary, accent} = palettes[key];
    const {width, height, data} = PNG.sync.read(fs.readFileSync('assets/board-colours/' + key + '.png'));
    const pixel = (x, y) => {
      const i = 4 * (width * Math.floor(y * height) + Math.floor(x * width));
      return '#' + data.subarray(i, i + 3).toString('hex');
    };
    assert.equal(pixel(.5, .45), primary, key + ' upper plate');
    assert.equal(pixel(.5, .94), accent, key + ' lower plate');
    const logoInk = primary === '#ffffff' ? accent : '#ffffff';
    let logoPixels = 0;
    for (let x = .30; x < .7; x += .01) {
      for (let y = .13; y < .24; y += .01) {
        if (pixel(x, y) === logoInk) logoPixels++;
      }
    }
    assert.ok(logoPixels > 20, key + ' logo');
  }
});
