import assert from 'node:assert/strict';
import test from 'node:test';

import { MIN_ZOOM, PAGE_CSS_WIDTH, computeFitZoom, minZoomFor } from '../fit-zoom.ts';

test('computeFitZoom shrinks the A4 page to fit a phone-width viewport', () => {
  // 390px phone, 16px padding on each side of the viewport.
  const fit = computeFitZoom(390);
  assert.ok(fit < MIN_ZOOM, `expected below ${MIN_ZOOM}, got ${fit}`);
  assert.ok(PAGE_CSS_WIDTH * fit <= 390 - 32, 'page must fit inside the padded viewport');
});

test('computeFitZoom never exceeds 100% and ignores unmeasured widths', () => {
  assert.equal(computeFitZoom(1600), 1);
  assert.equal(computeFitZoom(0), 1);
  assert.equal(computeFitZoom(Number.NaN), 1);
});

test('computeFitZoom keeps a readable floor on very small widths', () => {
  assert.equal(computeFitZoom(120), 0.25);
});

test('minZoomFor lowers the zoom-out floor only when the fit is smaller', () => {
  assert.equal(minZoomFor(0.44), 0.44);
  assert.equal(minZoomFor(1), MIN_ZOOM);
});
