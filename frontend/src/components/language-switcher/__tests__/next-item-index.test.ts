import assert from 'node:assert/strict';
import test from 'node:test';

import { nextItemIndex } from '../next-item-index.ts';

test('the arrows move one item and wrap around', () => {
  assert.equal(nextItemIndex('ArrowDown', 0, 6), 1);
  assert.equal(nextItemIndex('ArrowDown', 5, 6), 0);
  assert.equal(nextItemIndex('ArrowUp', 3, 6), 2);
  assert.equal(nextItemIndex('ArrowUp', 0, 6), 5);
});

test('Home and End go to the ends', () => {
  assert.equal(nextItemIndex('Home', 4, 6), 0);
  assert.equal(nextItemIndex('End', 1, 6), 5);
});

test('with no item focused the arrows start from the ends', () => {
  assert.equal(nextItemIndex('ArrowDown', -1, 6), 0);
  assert.equal(nextItemIndex('ArrowUp', -1, 6), 5);
});

test('other keys are left alone', () => {
  assert.equal(nextItemIndex('a', 1, 6), null);
  assert.equal(nextItemIndex('ArrowRight', 1, 6), null);
  assert.equal(nextItemIndex('Enter', 1, 6), null);
});
