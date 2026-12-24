import assert from 'node:assert/strict';
import test from 'node:test';

import { tickFractions } from '../tick-fractions.ts';

test('one tick per step, both ends included', () => {
  assert.deepEqual(tickFractions(0, 4, 1), [0, 0.25, 0.5, 0.75, 1]);
  assert.deepEqual(tickFractions(10, 20, 5), [0, 0.5, 1]);
});

test('a step that does not divide the range stops short of the end', () => {
  assert.deepEqual(tickFractions(0, 10, 4), [0, 0.4, 0.8]);
});

test('fractional steps keep the last tick', () => {
  const fractions = tickFractions(0, 0.3, 0.1);
  assert.equal(fractions.length, 4);
  assert.equal(fractions.at(-1), 1);
});

test('an empty range or step has no ticks', () => {
  assert.deepEqual(tickFractions(5, 5, 1), []);
  assert.deepEqual(tickFractions(0, 10, 0), []);
});
