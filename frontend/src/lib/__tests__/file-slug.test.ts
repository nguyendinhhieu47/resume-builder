import assert from 'node:assert/strict';
import test from 'node:test';

import { toFileSlug } from '../file-slug.ts';

test('Vietnamese names lose their accents but keep every letter', () => {
  assert.equal(toFileSlug('Lê Thị Thu Hà'), 'le-thi-thu-ha');
  assert.equal(toFileSlug('Đỗ Minh Khang'), 'do-minh-khang');
  assert.equal(toFileSlug('  Nguyễn  Hoàng—Bảo Ngọc! '), 'nguyen-hoang-bao-ngoc');
});

test('Japanese, Korean and Chinese names are kept as written', () => {
  assert.equal(toFileSlug('山田 太郎'), '山田-太郎');
  assert.equal(toFileSlug('김민준'), '김민준');
  assert.equal(toFileSlug('ガブリエル'), 'ガブリエル');
});

test('empty or symbol-only input falls back', () => {
  assert.equal(toFileSlug('', 'resume'), 'resume');
  assert.equal(toFileSlug('***', 'resume'), 'resume');
});
