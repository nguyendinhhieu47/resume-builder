import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fitPages, type Look } from '../fit-pages.ts';

/** `normal` and `tight`: how many pages the text takes, and how far down the last one it goes. */
function drawer(normal: [number, number], tight: [number, number] = normal) {
  const looks: Look[] = [];
  const draw = async (look: Look) => {
    looks.push(look);
    const [pages, lastPageUsed] = look.isTight ? tight : normal;
    return { look, pages, lastPageUsed };
  };
  return { looks, draw };
}
const measure = ({ pages, lastPageUsed }: { pages: number; lastPageUsed: number }) => ({ pages, lastPageUsed });

test('one page has no number, several have', async () => {
  for (const pages of [1, 2, 2, 1, 1, 3]) {
    const { look } = await fitPages(drawer([pages, 0.8]).draw, measure);
    assert.deepEqual(look, { showsPageNumbers: pages > 1, isTight: false });
  }
});

test('the next drawing with as many pages is drawn once', async () => {
  await fitPages(drawer([2, 0.8]).draw, measure);
  const { looks, draw } = drawer([3, 0.8]);
  await fitPages(draw, measure);
  assert.equal(looks.length, 1);
});

test('a few lines on a last page are drawn closer together, if that saves the page', async () => {
  const saved = await fitPages(drawer([2, 0.1], [1, 0.95]).draw, measure);
  assert.deepEqual(saved.look, { showsPageNumbers: false, isTight: true });
  const three = await fitPages(drawer([3, 0.1], [2, 0.95]).draw, measure);
  assert.deepEqual(three.look, { showsPageNumbers: true, isTight: true });
  const kept = await fitPages(drawer([2, 0.1], [2, 0.05]).draw, measure);
  assert.deepEqual(kept.look, { showsPageNumbers: true, isTight: false });
});

test('a last page with more on it is left alone', async () => {
  const { looks, draw } = drawer([2, 0.6], [1, 0.95]);
  await fitPages(draw, measure);
  assert.ok(looks.every(({ isTight }) => !isTight));
});
