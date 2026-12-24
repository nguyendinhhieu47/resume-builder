import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { anchorRectOf, barPlacement, pageRectsOf, popoverPlacement } from '../canvas/canvas-geometry.ts';

describe('pageRectsOf', () => {
  it('stacks the pages with the 24px gap of the page stack', () => {
    const { pageRects, stackWidth, stackHeight } = pageRectsOf([
      { width: 794, height: 1123 },
      { width: 794, height: 1123 },
    ]);
    assert.deepEqual(pageRects[1], { left: 0, top: 1147, width: 794, height: 1123 });
    assert.equal(stackWidth, 794);
    assert.equal(stackHeight, 2270);
  });

  it('centres a narrower page', () => {
    const { pageRects } = pageRectsOf([{ width: 800, height: 100 }, { width: 600, height: 100 }]);
    assert.equal(pageRects[1].left, 100);
  });

  it('has no height without pages', () => {
    assert.equal(pageRectsOf([]).stackHeight, 0);
  });
});

describe('anchorRectOf', () => {
  it('turns points on the page into pixels in the stack', () => {
    assert.deepEqual(
      anchorRectOf(
        { x: 10, y: 20, width: 100, height: 5 },
        { left: 0, top: 1147, width: 1190, height: 1684 },
        { width: 595, height: 842 },
      ),
      { left: 20, top: 1187, width: 200, height: 10 },
    );
  });
});

describe('popoverPlacement', () => {
  const stack = { width: 794, height: 1123 };

  it('opens under the field', () => {
    const place = popoverPlacement({ left: 60, top: 100, width: 80, height: 20 }, stack);
    assert.equal(place.top, 128);
    assert.equal(place.left, 60);
  });

  it('stays inside the page on the right', () => {
    const { left, width } = popoverPlacement({ left: 700, top: 100, width: 80, height: 20 }, stack);
    assert.equal(left + width, 794 - 8);
  });

  it('opens above a field at the end of the last page, touching it whatever its own height', () => {
    const place = popoverPlacement({ left: 60, top: 1000, width: 80, height: 20 }, stack);
    assert.equal(place.top, undefined);
    assert.equal(place.bottom, 1123 - 1000 + 8);
  });

  it('fits a page that is narrower than the card', () => {
    const { left, width } = popoverPlacement({ left: 200, top: 10, width: 80, height: 20 }, { width: 300, height: 424 });
    assert.equal(width, 284);
    assert.equal(left, 8);
  });
});

describe('barPlacement', () => {
  const page = { width: 595, height: 842 };

  it('sits above the block, at its right edge', () => {
    assert.deepEqual(barPlacement({ x: 45, y: 300, width: 505, height: 90 }, page, 1123), { below: false, atStart: false });
  });

  it('goes under a block that starts at the top of the page', () => {
    assert.equal(barPlacement({ x: 45, y: 20, width: 505, height: 90 }, page, 1123).below, true);
  });

  it('needs the same room in pixels at every zoom', () => {
    const block = { x: 45, y: 45, width: 505, height: 90 };
    assert.equal(barPlacement(block, page, 1684).below, false);
    assert.equal(barPlacement(block, page, 562).below, true);
  });

  it('starts at the left edge of a block in the left column, so it does not leave the page', () => {
    assert.equal(barPlacement({ x: 30, y: 300, width: 160, height: 90 }, page, 1123).atStart, true);
    assert.equal(barPlacement({ x: 400, y: 300, width: 160, height: 90 }, page, 1123).atStart, false);
  });
});
