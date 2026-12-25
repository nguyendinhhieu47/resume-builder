import assert from 'node:assert/strict';
import test from 'node:test';

import { countWords, isGoodLength } from '../word-count.ts';

test('counts what stands between spaces', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('  \n '), 0);
  assert.equal(countWords('Kỹ sư với 9+ năm kinh nghiệm'), 7);
  assert.equal(countWords('두 단어'), 2);
});

test('counts words in Chinese and Japanese, which have no spaces', () => {
  assert.ok(countWords('拥有八年以上高并发系统架构经验的后端工程师') > 5);
  assert.ok(countWords('分散システムの設計と開発に従事しました。') > 5);
});

test('the good length is the one the advice names', () => {
  assert.deepEqual([34, 35, 60, 61].map(isGoodLength), [false, true, true, false]);
});
