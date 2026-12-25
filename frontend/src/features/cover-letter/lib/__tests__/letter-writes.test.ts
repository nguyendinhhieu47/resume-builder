import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveSourceImports } from '../../../../lib/workspace/__tests__/stub-browser.ts';

resolveSourceImports();
const { createLetterWrites } = await import('../letter-writes.ts');

const text = (greeting: string) => ({ title: 'Thư', content: { greeting } }) as never;

test('the opened text is known however many saves had no answer, also after a reload', () => {
  const writes = createLetterWrites([], text('mở ra'));
  for (let count = 0; count < 30; count++) writes.note(text(`gõ ${count}`));
  assert.deepEqual(['mở ra', 'gõ 5', 'gõ 29'].map((greeting) => writes.has(text(greeting))), [true, false, true]);

  const later = createLetterWrites(writes.list());
  for (let count = 30; count < 60; count++) later.note(text(`gõ ${count}`));
  assert.ok(later.has(text('mở ra')));
});

test('a text the server took is what the letter is based on from then on', () => {
  const writes = createLetterWrites([], text('mở ra'));
  writes.note(text('một'));
  writes.settle(text('một'), true);
  assert.deepEqual([writes.has(text('mở ra')), writes.has(text('một'))], [false, true]);
  // Typed back to that and refused: the server still has it from before.
  writes.note(text('một'));
  writes.settle(text('một'), false);
  assert.ok(writes.has(text('một')));
});
