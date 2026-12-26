import assert from 'node:assert/strict';
import test from 'node:test';

import { firstOnScreen, placeBubble, ringAround, visiblePart, type Box, type Size } from '../tour-geometry.ts';

const desktop = { width: 1280, height: 800 };
const phone = { width: 360, height: 640 };
const hidden = { left: 0, top: 0, width: 0, height: 0 };
const rail = { left: 12, top: 180, width: 72, height: 56 };
const bar = { left: 80, top: 580, width: 64, height: 56 };

test('of two buttons for one place, the one that is shown', () => {
  assert.deepEqual(firstOnScreen([rail, hidden], desktop), rail);
  assert.deepEqual(firstOnScreen([hidden, bar], phone), bar);
  assert.equal(firstOnScreen([hidden, hidden], phone), null);
  assert.equal(firstOnScreen([{ ...bar, top: 900 }], phone), null);
  assert.equal(firstOnScreen([], phone), null);
});

test('of a list that scrolls, the part that is seen', () => {
  const panel = { left: 0, top: 80, width: 360, height: 480 };
  assert.deepEqual(visiblePart({ left: 14, top: -100, width: 332, height: 900 }, panel), {
    left: 14,
    top: 80,
    width: 332,
    height: 480,
  });
  assert.deepEqual(firstOnScreen([visiblePart({ left: 14, top: 700, width: 332, height: 50 }, panel)], phone), null);
});

test('the ring stays on the screen around something larger than it', () => {
  const ring = ringAround({ left: 14, top: 72, width: 332, height: 900 }, phone);
  assert.ok(ring.left >= 4 && ring.top >= 4);
  assert.ok(ring.left + ring.width <= 356 && ring.top + ring.height <= 636);
});

test('the bubble is on the screen and, where there is room, not on the ring', () => {
  const bubble = { width: 320, height: 190 };
  const isInside = (at: { left: number; top: number }, screen: Size) =>
    at.left >= 8 &&
    at.top >= 8 &&
    at.left + bubble.width <= screen.width - 8 &&
    at.top + bubble.height <= screen.height - 8;
  const overlaps = (at: { left: number; top: number }, ring: Box) =>
    at.left < ring.left + ring.width &&
    at.left + bubble.width > ring.left &&
    at.top < ring.top + ring.height &&
    at.top + bubble.height > ring.top;
  const pdf = { left: 1090, top: 12, width: 150, height: 48 };
  for (const [target, screen] of [
    [rail, desktop],
    [pdf, desktop],
    [bar, phone],
  ] as const) {
    const ring = ringAround(target, screen);
    const at = placeBubble(ring, bubble, screen);
    assert.ok(isInside(at, screen));
    assert.ok(!overlaps(at, ring));
  }
  const list = ringAround({ left: 14, top: 72, width: 332, height: 900 }, phone);
  assert.ok(isInside(placeBubble(list, bubble, phone), phone));
});

test('a bubble larger than the screen shows its beginning', () => {
  assert.deepEqual(placeBubble(ringAround(bar, phone), { width: 400, height: 700 }, phone), { left: 8, top: 8 });
});
