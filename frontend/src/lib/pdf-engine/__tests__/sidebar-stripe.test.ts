import assert from 'node:assert/strict';
import test from 'node:test';
import { inflateSync } from 'node:zlib';

import { computeSidebarStripe, encodeStripePng } from '../sidebar-stripe.ts';

function decodePng(dataUri: string) {
  assert.ok(dataUri.startsWith('data:image/png;base64,'));
  const bytes = Buffer.from(dataUri.slice('data:image/png;base64,'.length), 'base64');
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = -1;
  const idat: Buffer[] = [];
  while (offset < bytes.length) {
    const len = bytes.readUInt32BE(offset);
    const type = bytes.subarray(offset + 4, offset + 8).toString('latin1');
    const data = bytes.subarray(offset + 8, offset + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      colorType = data[9];
    }
    if (type === 'IDAT') idat.push(data);
    offset += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const pixel = (x: number) =>
    '#' + [raw[1 + x * 3], raw[2 + x * 3], raw[3 + x * 3]].map((v) => v.toString(16).padStart(2, '0')).join('');
  return { width, height, colorType, pixel };
}

test('computeSidebarStripe left A4 runs from the page edge to the middle of the gap', () => {
  const r = computeSidebarStripe({ pageWidthPt: 595.28, marginPt: 45, sidebarWidthPct: 34, gapPt: 14, side: 'left' });
  assert.equal(r.startPt, 0);
  assert.ok(Math.abs(r.endPt - (45 + (595.28 - 90 - 14) * 0.34 + 7)) < 0.01);
});

test('computeSidebarStripe right Letter runs from the middle of the gap to the right edge', () => {
  const r = computeSidebarStripe({ pageWidthPt: 612, marginPt: 45, sidebarWidthPct: 34, gapPt: 14, side: 'right' });
  assert.equal(r.endPt, 612);
  assert.ok(Math.abs(r.startPt - (612 - 45 - (612 - 90 - 14) * 0.34 - 7)) < 0.01);
});

test('encodeStripePng paints the stripe colour inside the range and the page colour outside', () => {
  const pageWidthPt = 595.28;
  const { startPt, endPt } = computeSidebarStripe({ pageWidthPt, marginPt: 45, sidebarWidthPct: 34, gapPt: 14, side: 'left' });
  const png = decodePng(encodeStripePng({ pageWidthPt, startPt, endPt, stripeHex: '#3f4a42', pageHex: '#ffffff' }));
  assert.equal(png.width, 1200);
  assert.equal(png.height, 1);
  assert.equal(png.colorType, 2);
  assert.equal(png.pixel(0), '#3f4a42');
  assert.equal(png.pixel(1199), '#ffffff');
  assert.equal(png.pixel(Math.round((endPt / pageWidthPt) * 1200) + 1), '#ffffff');
});

test('encodeStripePng right-side stripe leaves the left edge in the page colour', () => {
  const png = decodePng(
    encodeStripePng({ pageWidthPt: 612, startPt: 400, endPt: 612, stripeHex: '#6e1f2b', pageHex: '#fafafa', widthPx: 600 })
  );
  assert.equal(png.width, 600);
  assert.equal(png.pixel(0), '#fafafa');
  assert.equal(png.pixel(599), '#6e1f2b');
});
