import assert from 'node:assert/strict';
import test from 'node:test';

import { resolvePhotoInks, splitNameForTwoWeights } from '../photo-shapes.ts';

test('resolvePhotoInks picks dark ink on #f6dfe4 and white ink on #1e2f45', () => {
  assert.deepEqual(resolvePhotoInks('#f6dfe4'), { ink: '#111827', subInk: '#4b5563' });
  assert.deepEqual(resolvePhotoInks('#1e2f45'), { ink: '#ffffff', subInk: '#e5e7eb' });
});

test('resolvePhotoInks gives small text a stronger ink on a middle tone, and takes a chosen ink for all', () => {
  assert.deepEqual(resolvePhotoInks('#7f9a7e'), { ink: '#ffffff', subInk: '#111827' });
  assert.deepEqual(resolvePhotoInks('#e07a2f', '#291a10'), { ink: '#291a10', subInk: '#291a10' });
});

test('splitNameForTwoWeights makes the last word the bold part', () => {
  assert.deepEqual(splitNameForTwoWeights('Nguyễn Hoàng Bảo Ngọc'), { light: 'Nguyễn Hoàng Bảo', bold: 'Ngọc' });
  assert.deepEqual(splitNameForTwoWeights('  Lan  '), { light: '', bold: 'Lan' });
  assert.deepEqual(splitNameForTwoWeights(''), { light: '', bold: '' });
});

test('starPolygonPoints returns 10 points with the first straight up', async () => {
  const { starPolygonPoints } = await import('../photo-shapes.ts');
  const pairs = starPolygonPoints(10, 10, 10).split(' ');
  assert.equal(pairs.length, 10);
  assert.equal(pairs[0], '10,0');
  for (const p of pairs) assert.match(p, /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/);
});

// pdf.js (and text extractors like it) insert a space between glyphs once the extra
// advance exceeds ~0.102 x font size, turning "HỌC VẤN" into "H Ọ C V Ấ N".
test('readableTracking keeps letter spacing below the word-splitting threshold', async () => {
  const { readableTracking } = await import('../photo-shapes.ts');
  assert.equal(readableTracking(10, 1.4), 0.9);
  assert.equal(readableTracking(21, 3), 1.89);
  assert.equal(readableTracking(22, 1), 1);
  assert.equal(readableTracking(10, 0.3), 0.3);
  for (const [fs, ls] of [[8, 2.6], [9.5, 2.2], [12, 1.6], [25, 1.2], [15.5, 0.8]]) {
    assert.ok(readableTracking(fs, ls) < 0.102 * fs, `${fs}/${ls}`);
  }
});

test('diagonalHeaderHeight keeps the usual height and grows for long content', async () => {
  const { diagonalHeaderHeight } = await import('../photo-shapes.ts');
  const base = {
    name: 'Lê Thu Hà',
    title: 'Nhân viên kinh doanh',
    contacts: ['0901 234 567', 'ha.le@example.com', 'Quận 3, TP. Hồ Chí Minh'],
    textWidthPt: 300,
    nameFs: 20,
    baseFs: 10,
    fontCategory: 'sans' as const,
    avatarPt: 70,
    bleedTop: 28,
  };
  assert.equal(diagonalHeaderHeight(base), 28 + 128);

  const long = {
    ...base,
    name: 'Nguyễn Thị Phương Thảo Nguyên Hạnh',
    title: 'Chuyên viên phát triển kinh doanh khu vực miền Nam và Tây Nguyên',
    contacts: [
      ...base.contacts,
      'linkedin.com/in/nguyen-thi-phuong-thao',
      'portfolio.example.com/phuong-thao',
      '15/08/1996',
    ],
  };
  const tall = diagonalHeaderHeight(long);
  assert.ok(tall > 28 + 128, `long content should grow the header, got ${tall}`);
  assert.ok(diagonalHeaderHeight({ ...long, textWidthPt: 200 }) > tall, 'narrower text column is taller');
});
