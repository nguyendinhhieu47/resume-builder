import assert from 'node:assert/strict';
import test from 'node:test';

import { initials } from '../initials.ts';

test('takes the first letter of the first and last word', () => {
  assert.equal(initials('Nguyễn Đình Hiếu'), 'NH');
  assert.equal(initials('  ada   lovelace '), 'AL');
});

test('takes up to two letters of a single word', () => {
  assert.equal(initials('đoàn'), 'ĐO');
  assert.equal(initials('a'), 'A');
});

test('keeps a decomposed accent with its letter', () => {
  assert.equal(initials('A\u0301nh').normalize('NFC'), 'Á'.normalize('NFC') + 'N');
});

test('takes one character of a Chinese, Japanese or Korean name', () => {
  assert.equal(initials('山田 太郎'), '山');
  assert.equal(initials('김민수'), '김');
  assert.equal(initials('たなか'), 'た');
});

test('is empty for a blank name', () => {
  assert.equal(initials('  '), '');
  assert.equal(initials(''), '');
});

test('does not split a character without Intl.Segmenter', (t) => {
  const { Segmenter } = Intl;
  t.after(() => Object.assign(Intl, { Segmenter }));
  Object.assign(Intl, { Segmenter: undefined });

  assert.equal(initials('𝒜da'), '𝒜D');
});
