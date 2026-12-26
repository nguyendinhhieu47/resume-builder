import assert from 'node:assert/strict';
import test from 'node:test';

import { boxOutline, ringOutline } from '../doodle-shapes.ts';

const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
const xs = (d: string) => numbers(d).filter((_, index) => index % 2 === 0);
const ys = (d: string) => numbers(d).filter((_, index) => index % 2 === 1);

test('a box stays within a few pixels of its element', () => {
  for (const [w, h] of [[40, 32], [320, 48], [340, 520]]) {
    const d = boxOutline(w, h, { seed: 5, stroke: 3 });
    assert.ok(Math.min(...xs(d)) >= -6 && Math.max(...xs(d)) <= w + 6, `${w}×${h}`);
    assert.ok(Math.min(...ys(d)) >= -6 && Math.max(...ys(d)) <= h + 6, `${w}×${h}`);
  }
});

test('a tail reaches out on its own side only', () => {
  const left = boxOutline(320, 200, { seed: 5, stroke: 3, tail: 'left' });
  assert.ok(Math.min(...xs(left)) >= -24 && Math.min(...xs(left)) < -10);
  assert.ok(Math.max(...ys(left)) <= 206);
  const bottom = boxOutline(320, 200, { seed: 5, stroke: 3, tail: 'bottom' });
  assert.ok(Math.max(...ys(bottom)) <= 224 && Math.max(...ys(bottom)) > 210);
  assert.ok(Math.min(...xs(bottom)) >= -6);
});

test('nothing is drawn before there is a size', () => {
  assert.equal(boxOutline(0, 0, { seed: 1, stroke: 3 }), '');
  assert.equal(ringOutline(0, 40), '');
});

test('a ring stays inside its own picture', () => {
  const d = ringOutline(200, 60);
  assert.ok(Math.min(...xs(d)) >= 0 && Math.max(...xs(d)) <= 200);
  assert.ok(Math.min(...ys(d)) >= 0 && Math.max(...ys(d)) <= 60);
});
