import assert from 'node:assert/strict';
import test from 'node:test';

import { SHAPE_NAMES, shapePath } from '../shape-paths.ts';

test('every shape is a closed path inside the 0-100 box', () => {
  for (const name of SHAPE_NAMES) {
    const path = shapePath(name);
    assert.ok(path.startsWith('M'), `${name} starts with M`);
    assert.ok(path.endsWith('Z'), `${name} ends with Z`);
    // Every command is followed by coordinates only, so all the tokens left are numbers.
    const numbers = path.split(/[MLCZ\s,]+/).filter(Boolean).map(Number);
    assert.ok(numbers.length > 0, `${name} has coordinates`);
    for (const value of numbers) {
      assert.ok(Number.isFinite(value) && value >= 0 && value <= 100, `${name}: ${value}`);
    }
  }
});

test('the shapes all differ', () => {
  assert.equal(new Set(SHAPE_NAMES.map(shapePath)).size, SHAPE_NAMES.length);
});
