import assert from 'node:assert/strict';
import test from 'node:test';

import { bestValue, chosenPack } from '../pack-choice.ts';
import { shop } from './samples-shop.ts';

const { packs } = shop();

test('the pack in the middle is chosen until somebody chooses', () => {
  assert.equal(chosenPack(packs, [null, null])?.id, 'medium');
  assert.equal(chosenPack(packs.slice(0, 2), [])?.id, 'small');
  assert.equal(chosenPack([], ['small']), null);
});

test('a choice counts before the address, and one off sale does not count', () => {
  assert.equal(chosenPack(packs, ['large', 'small'])?.id, 'large');
  assert.equal(chosenPack(packs, [null, 'small'])?.id, 'small');
  assert.equal(chosenPack(packs, ['gone', 'small'])?.id, 'small');
  assert.equal(chosenPack(packs, ['gone', 'gone too'])?.id, 'medium');
});

test('the best price per credit is only said where it is true of one pack', () => {
  assert.equal(bestValue(packs), 'large');
  assert.equal(bestValue(packs.slice(0, 1)), null);
  assert.equal(bestValue([]), null);
  assert.equal(
    bestValue([
      { id: 'a', priceVnd: 10000, credits: 10 },
      { id: 'b', priceVnd: 20000, credits: 20 },
    ]),
    null,
  );
});
