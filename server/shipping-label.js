'use strict';

const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {hongKongAddressParts} = require('./hong-kong-district');
const latin = /^[\x20-\xff‘’“”–—]+$/;
let background;
let script;
let hantFont;

const mm = 72 / 25.4;
const labelWidth = 88 * mm;
const labelHeight = labelWidth * 788 / 1390;
const ink = '#1F3D26';
const left = 13.818;
const contentWidth = 164;
const addressLineOffsets = [68.374, 87.038, 104.804, 123.109];
const shippingLabelPrintTip = '<p>收件地址 PDF 請用 A4 橫向、100% 實際大小列印。</p>';

function addressLines(value) {
  const lines = value.split(/[\r\n]+/).map(line => line.trim()).filter(Boolean);
  return lines.length === 1 ? lines[0].split(/(?<=[,，])\s*/).filter(Boolean) : lines;
}

function wrap(doc, lines, size, latinFont = 'Times-Italic') {
  const rows = [];
  const segmenter = new Intl.Segmenter('zh-Hant', {granularity: 'word'});
  for (const text of lines) {
    if (!text) continue;
    const font = latin.test(text) ? latinFont : 'Hant';
    doc.font(font).fontSize(size);
    let row = '';
    const add = part => { rows.push({text: part, font}); };
    for (const {segment} of segmenter.segment(text)) {
      if (doc.widthOfString(row + segment) <= contentWidth) {
        row += row.length || segment.trim() ? segment : '';
        continue;
      }
      if (row.trim()) add(row.trim());
      row = segment.trimStart();
      if (doc.widthOfString(row) <= contentWidth) continue;
      let chunk = '';
      for (const glyph of row) {
        if (doc.widthOfString(chunk + glyph) > contentWidth) {
          add(chunk);
          chunk = '';
        }
        chunk += glyph;
      }
      row = chunk;
    }
    if (row.trim()) add(row.trim());
  }
  return rows;
}

function addressLabels(doc, [name, ...address]) {
  let layout;
  for (const size of [12, 11, 10, 9]) {
    const rows = [...wrap(doc, [name], size, 'Times-BoldItalic'), ...wrap(doc, address, size)];
    layout = {rows, size};
    if (rows.length <= addressLineOffsets.length) break;
  }
  const {rows, size} = layout;
  const labels = [];
  for (let i = 0; i < rows.length; i += addressLineOffsets.length) {
    labels.push(rows.slice(i, i + addressLineOffsets.length)
      .map((row, index) => ({...row, size, offset: addressLineOffsets[index]})));
  }
  return labels;
}

function hongKongLabels(doc, name, {street, district, country}) {
  const recipient = wrap(doc, [name], 11.84, 'Times-BoldItalic');
  const streetText = street.split(/[,，;；\r\n]+/).map(line => line.trim()).filter(Boolean).join(', ');
  const continuedName = recipient.slice(1).map(row => row.text);
  const addressAtSize = size => [
    ...wrap(doc, continuedName, size, 'Times-BoldItalic'),
    ...wrap(doc, [streetText], size)
  ];
  const fullSize = addressAtSize(11.48);
  const size = fullSize.length > 1 ? 8.5 : 11.48;
  const rows = fullSize.length > 1 ? addressAtSize(size) : fullSize;
  const locality = [
    ...(district ? [{text: district, font: 'Times-Italic', size: 11.3, offset: addressLineOffsets[2]}] : []),
    {text: country, font: 'Times-Italic', size: 11.3, offset: addressLineOffsets[3]}
  ];
  const labels = [];
  for (let i = 0; i < Math.max(1, rows.length); i += 2) {
    const streetRows = rows.slice(i, i + 2);
    const offsets = streetRows.length === 2 ? [81, 89] : [addressLineOffsets[1]];
    labels.push([
      {...recipient[0], size: 11.84, offset: addressLineOffsets[0]},
      ...streetRows.map((row, index) => ({...row, size, offset: offsets[index]})),
      ...locality
    ]);
  }
  return labels;
}

function drawLabel(doc, artwork, rows, slot, index, total) {
  const col = slot % 3;
  const row = Math.floor(slot / 3);
  const x = 12.5 * mm + col * (labelWidth + 4 * mm);
  const y = 69.926 + row * 157.005;
  doc.image(artwork, x, y, {width: labelWidth, height: labelHeight});
  for (const {text, font, size, offset} of rows) {
    doc.fillColor(ink).font(font).fontSize(size).text(text, x + left, y + offset,
      {lineBreak: false, baseline: 'alphabetic'});
  }
  if (total > 1) {
    doc.fillColor(ink).font('Script').fontSize(7)
      .text((index + 1) + ' / ' + total, x + 216, y + 65, {lineBreak: false});
  }
}

async function shippingLabelAttachment(order, {threeAcross = false} = {}) {
  const name = typeof order?.shipName === 'string' ? order.shipName.trim() : '';
  const address = typeof order?.shipAddress === 'string' ? order.shipAddress.trim() : '';
  if (!name || name.length > 120 || !address || address.length > 1000) return null;

  const locality = hongKongAddressParts(address);
  const lines = [name, ...addressLines(address)].map(line => line.replace(/\s+/g, ' '));
  // Checkout and sign-in share this module. Load the renderer and its assets only for PDFs.
  const [{default: PDFDocument, registerStdFonts}, boldItalic, italic] = await Promise.all([
    import('pdfkit'),
    import('pdfkit/standard-fonts/TimesBoldItalic'),
    import('pdfkit/standard-fonts/TimesItalic')
  ]);
  registerStdFonts(boldItalic.default, italic.default);
  background ??= readFileSync(join(process.cwd(), 'server/print-assets/address-vintage.jpg'));
  script ??= readFileSync(join(process.cwd(), 'node_modules/@fontsource/pinyon-script/files/pinyon-script-latin-400-normal.woff'));
  const doc = new PDFDocument({
    size: 'A4', layout: 'landscape', margin: 0, autoFirstPage: false, font: script,
    displayTitle: true, info: {Title: '8TSUN8 Shipping Address', Creator: '8TSUN8'}
  });
  doc.registerFont('Script', script);
  if (lines.some(text => !latin.test(text))) {
    hantFont ??= readFileSync(join(process.cwd(), 'node_modules/@embedpdf/fonts-tc/fonts/NotoSansHant-Regular.otf'));
    doc.registerFont('Hant', hantFont);
  }
  const pdf = new Promise((resolve, reject) => {
    const chunks = [];
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  const labels = locality ? hongKongLabels(doc, lines[0], locality) : addressLabels(doc, lines);
  const artwork = doc.openImage(background);
  const total = labels.length;
  const copies = threeAcross ? 3 : 1;
  for (let i = 0; i < total; i++) {
    const slot = (i * copies) % 9;
    if (slot === 0) doc.addPage();
    for (let copy = 0; copy < copies; copy++) {
      drawLabel(doc, artwork, labels[i], slot + copy, i, total);
    }
  }

  doc.end();
  return {
    filename: '8TSUN8-收件地址.pdf',
    content: (await pdf).toString('base64'),
    content_type: 'application/pdf'
  };
}

module.exports = {shippingLabelAttachment, shippingLabelPrintTip};
