import assert from 'node:assert/strict';
import test from 'node:test';

import { TOUR, type TourStop } from '../guide-flow.ts';
import { createStopReport } from '../stop-report.ts';

const all = [...TOUR];
const toolsOnly: TourStop[] = ['templates', 'check', 'pdf'];

test('the first report waits for the list of sections, but not for ever', () => {
  const report = createStopReport(1500);
  assert.equal(report(toolsOnly, 0), null);
  assert.deepEqual(report(all, 100), all);

  const without = createStopReport(1500);
  assert.equal(without(toolsOnly, 0), null);
  assert.equal(without(toolsOnly, 1400), null);
  assert.deepEqual(without(toolsOnly, 1500), toolsOnly);
});

test('after that only what changes is reported', () => {
  const report = createStopReport(1500);
  report(all, 0);
  assert.equal(report(all, 16), null);
  assert.deepEqual(report(toolsOnly, 32), toolsOnly);
  assert.equal(report(toolsOnly, 48), null);
});

test('a page that is hidden for a moment, while a part of it loads, does not end the tour', () => {
  const report = createStopReport(1500);
  report(all, 0);
  assert.equal(report([], 1000), null);
  assert.equal(report([], 1500), null);
  assert.equal(report(all, 1600), null);
  // And the next time it is counted from the beginning.
  assert.equal(report([], 5000), null);
  assert.equal(report([], 6400), null);
  assert.deepEqual(report([], 6500), []);
});
