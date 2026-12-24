import assert from 'node:assert/strict';
import test from 'node:test';

import { clampSplitRatio, ratioAtPointer, ratioForKey, splitBounds } from '../split-ratio.ts';

test('a stored or typed ratio is kept inside 25–75', () => {
  assert.equal(clampSplitRatio('62.5'), 62.5);
  assert.equal(clampSplitRatio(40), 40);
  assert.equal(clampSplitRatio(10), 25);
  assert.equal(clampSplitRatio('90'), 75);
});

test('anything unusable is 50', () => {
  for (const value of [null, undefined, 'abc', '', '  ', '62abc', NaN, Infinity, {}, true]) {
    assert.equal(clampSplitRatio(value), 50, `value: ${String(value)}`);
  }
});

test('the limits narrow so that the panel keeps 320px and the preview 360px', () => {
  assert.deepEqual(splitBounds(2000), { min: 25, max: 75 });
  // 894px: 320px is 35.8 %, and the preview needs 360px + the 12px splitter.
  const { min, max } = splitBounds(894);
  assert.equal(min.toFixed(1), '35.8');
  assert.equal(max.toFixed(1), '58.4');
});

test('an unmeasured stage has the plain limits, a too narrow one a single position', () => {
  assert.deepEqual(splitBounds(0), { min: 25, max: 75 });
  const narrow = splitBounds(500);
  assert.equal(narrow.min, 64);
  assert.equal(narrow.max, 64);
});

test('the pointer puts the middle of the splitter under itself', () => {
  const bounds = { min: 25, max: 75 };
  assert.equal(ratioAtPointer(506, 100, 1000, bounds), 40);
  assert.equal(ratioAtPointer(0, 100, 1000, bounds), 25);
  assert.equal(ratioAtPointer(5000, 100, 1000, bounds), 75);
});

test('arrows move 2, Home and End go to the limits, other keys do nothing', () => {
  const bounds = { min: 30, max: 60 };
  assert.equal(ratioForKey('ArrowLeft', 50, bounds), 48);
  assert.equal(ratioForKey('ArrowRight', 50, bounds), 52);
  assert.equal(ratioForKey('ArrowLeft', 31, bounds), 30);
  assert.equal(ratioForKey('ArrowRight', 59, bounds), 60);
  assert.equal(ratioForKey('Home', 50, bounds), 30);
  assert.equal(ratioForKey('End', 50, bounds), 60);
  assert.equal(ratioForKey('Tab', 50, bounds), null);
});

test('an editor can start from another ratio', () => {
  assert.equal(clampSplitRatio(null, 37), 37);
  assert.equal(clampSplitRatio('60', 37), 60);
});
