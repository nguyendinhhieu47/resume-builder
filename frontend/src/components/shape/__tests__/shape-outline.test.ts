import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SHAPE_NAMES, shapeOutline } from '../shape-paths.ts';

const points = (path: string) =>
  [...path.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);

describe('shapeOutline', () => {
  it('draws every shape with the same commands, so one can morph into another', () => {
    const skeletons = new Set(SHAPE_NAMES.map((name) => shapeOutline(name, 72).replace(/[-\d. ]/g, '')));
    assert.deepEqual([...skeletons], [`M${'L'.repeat(71)}Z`]);
  });

  it('keeps every point inside the 0-100 box', () => {
    for (const name of SHAPE_NAMES) {
      for (const value of points(shapeOutline(name, 72)).flat()) {
        assert.ok(value >= 0 && value <= 100, `${name}: ${value}`);
      }
    }
  });

  it('follows the shape: a circle keeps one radius, the pill is wider than tall', () => {
    for (const [x, y] of points(shapeOutline('circle', 72))) {
      assert.ok(Math.abs(Math.hypot(x - 50, y - 50) - 50) < 0.3, `${x} ${y}`);
    }
    const pill = points(shapeOutline('pill', 72));
    const span = (axis: 0 | 1) =>
      Math.max(...pill.map((p) => p[axis])) - Math.min(...pill.map((p) => p[axis]));
    assert.ok(Math.abs(span(0) - 100) < 0.5);
    assert.ok(Math.abs(span(1) - 64) < 0.5);
  });
});
