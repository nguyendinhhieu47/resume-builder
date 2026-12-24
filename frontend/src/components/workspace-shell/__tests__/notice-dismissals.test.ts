import assert from 'node:assert/strict';
import test from 'node:test';

import { createNoticeDismissals } from '../notice-dismissals.ts';

function memory(entries = new Map<string, string>()) {
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
  };
}

test('closing is remembered for that person only, also after a reload', () => {
  const storage = memory();
  const notices = createNoticeDismissals(() => storage);
  let changes = 0;
  notices.subscribe(() => changes++);

  assert.equal(notices.isClosed('a'), false);
  notices.close('a');
  assert.equal(changes, 1);
  assert.equal(notices.isClosed('a'), true);
  assert.equal(notices.isClosed('b'), false);
  assert.equal(createNoticeDismissals(() => storage).isClosed('a'), true);
});

test('without storage it stays closed until the page is left', () => {
  const notices = createNoticeDismissals(() => {
    throw new Error('SecurityError');
  });
  assert.equal(notices.isClosed('a'), false);
  notices.close('a');
  assert.equal(notices.isClosed('a'), true);
});
