import assert from 'node:assert/strict';
import test from 'node:test';

import { endsTag, splitTags } from '../tags.ts';

test('a list pasted with commas is one tag each', () => {
  assert.deepEqual(splitTags('Leo núi, Bơi, Đọc sách'), ['Leo núi', 'Bơi', 'Đọc sách']);
  assert.deepEqual(splitTags('등산,go'), ['등산', 'go']);
  assert.deepEqual(splitTags('阅读，登山、go'), ['阅读', '登山', 'go']);
  assert.deepEqual(splitTags('Python 3,Go'), ['Python 3', 'Go']);
});

test('spare commas and spaces add nothing', () => {
  assert.deepEqual(splitTags(' ,Go,, ， Rust、'), ['Go', 'Rust']);
  assert.deepEqual(splitTags(' , '), []);
});

test('a comma that is part of a tag stays', () => {
  assert.deepEqual(splitTags('Excel (VLOOKUP, Pivot), SQL'), ['Excel (VLOOKUP, Pivot)', 'SQL']);
  assert.deepEqual(splitTags('設計（構造、意匠）、施工'), ['設計（構造、意匠）', '施工']);
  assert.deepEqual(splitTags('1,000 km, 2,5 m'), ['1,000 km', '2,5 m']);
  assert.deepEqual(splitTags('Excel (A, B (C), D), SQL'), ['Excel (A, B (C), D)', 'SQL']);
  assert.deepEqual(splitTags('Excel（A, B (C), D), SQL'), ['Excel（A, B (C), D)', 'SQL']);
});

test('a bracket without its other half holds nothing together', () => {
  assert.deepEqual(splitTags('1) Go, 2) Rust'), ['1) Go', '2) Rust']);
  assert.deepEqual(splitTags('Go (lang, Rust, C'), ['Go (lang', 'Rust', 'C']);
  assert.deepEqual(splitTags('a) Excel (A, B), b) SQL'), ['a) Excel (A, B)', 'b) SQL']);
  assert.deepEqual(splitTags('Go (lang, Excel (A, B), C'), ['Go (lang', 'Excel (A, B)', 'C']);
});

test('a comma typed after a text adds it, unless more of the same tag may follow', () => {
  assert.equal(endsTag('Go'), true);
  assert.equal(endsTag('Excel (A, B)'), true);
  assert.equal(endsTag('1) Go'), true);
  assert.equal(endsTag('Excel (A'), false);
  assert.equal(endsTag('Excel (A, B (C)'), false);
  assert.equal(endsTag('1'), false);
});
