import assert from 'node:assert/strict';
import test from 'node:test';

import { pageScroll } from '../panel-fit.ts';

const at = (over: Partial<Parameters<typeof pageScroll>[0]>) =>
  pageScroll({ panelTop: 324, stickyTop: 96, needed: 480, cardTop: 324, cardBottom: 621, windowHeight: 900, ...over });

test('the page stays where it is when the choices fit and the card is in view', () => {
  assert.equal(at({}), 0);
});

test('a low window: the panel goes up to its sticky line', () => {
  assert.equal(at({ windowHeight: 620 }), 324 - 96);
});

test('it goes on until the pressed card is in view', () => {
  // The grid has made room for the panel and the card is a row lower than before.
  assert.equal(at({ windowHeight: 620, cardTop: 700, cardBottom: 997 }), 997 + 24 - 620);
});

test('a panel that already sticks only brings the card into view', () => {
  assert.equal(at({ panelTop: 96, windowHeight: 620, cardTop: 72, cardBottom: 369 }), 72 - 96);
  assert.equal(at({ panelTop: 96, windowHeight: 620, cardTop: 200, cardBottom: 497 }), 0);
});

test('a card taller than the window shows its top', () => {
  assert.equal(at({ panelTop: 96, windowHeight: 400, cardTop: 200, cardBottom: 600 }), 200 - 96);
});
