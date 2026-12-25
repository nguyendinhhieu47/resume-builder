import assert from 'node:assert/strict';
import test from 'node:test';

import { createSeenNotices } from '../seen-notices.ts';

test('the notice is seen once per person, also after a reload', () => {
  const kept = new Map<string, string>();
  const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
  const notices = createSeenNotices(() => storage);
  let told = 0;
  notices.subscribe(() => (told += 1));
  assert.equal(notices.isSeen('an'), false);
  notices.markSeen('an');
  notices.markSeen('an');
  assert.deepEqual([notices.isSeen('an'), notices.isSeen('binh'), told], [true, false, 1]);
  assert.equal(createSeenNotices(() => storage).isSeen('an'), true);
});

test('without storage it is remembered until the page is left', () => {
  const notices = createSeenNotices(() => {
    throw new DOMException('blocked', 'SecurityError');
  });
  assert.equal(notices.isSeen('an'), false);
  notices.markSeen('an');
  assert.equal(notices.isSeen('an'), true);
});
