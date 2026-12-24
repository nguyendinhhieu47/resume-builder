import assert from 'node:assert/strict';
import test from 'node:test';

import { entriesAfterBack, focusEntry, isEntryOpen, toggleEntry } from '../open-entries.ts';

const open = (...ids: string[]) => new Set(ids);

test('opening an entry selects it and keeps the selected one open', () => {
  const next = toggleEntry({ expanded: open(), selectedId: 'a' }, 'b');
  assert.equal(next.selectedId, 'b');
  assert.ok(isEntryOpen(next, 'a') && isEntryOpen(next, 'b'));
});

test('closing the selected entry leaves nothing selected and the others open', () => {
  const next = toggleEntry({ expanded: open('a', 'b'), selectedId: 'b' }, 'b');
  assert.equal(next.selectedId, null);
  assert.deepEqual([...next.expanded], ['a']);
});

test('closing another entry does not touch the selection', () => {
  const next = toggleEntry({ expanded: open('a', 'b'), selectedId: 'b' }, 'a');
  assert.equal(next.selectedId, 'b');
  assert.ok(!isEntryOpen(next, 'a') && isEntryOpen(next, 'b'));
});

test('typing in another open entry keeps the one that was only selected open', () => {
  const next = focusEntry({ expanded: open('b'), selectedId: 'a' }, 'b');
  assert.equal(next.selectedId, 'b');
  assert.ok(isEntryOpen(next, 'a') && isEntryOpen(next, 'b'));
});

test('Back closes only the entry it leaves, and everything when it leaves the section', () => {
  const item = { kind: 'item', sectionId: 'awards', itemId: 'b' } as const;
  const section = { kind: 'section', sectionId: 'awards' } as const;
  assert.deepEqual([...entriesAfterBack(open('a', 'b'), item, section)], ['a']);
  // The panel closed the entry itself and went back in the history: the others stay.
  assert.deepEqual([...entriesAfterBack(open('a'), section, section)], ['a']);
  assert.deepEqual([...entriesAfterBack(open('a', 'b'), item, null)], []);
  assert.deepEqual([...entriesAfterBack(open('a'), section, { kind: 'section', sectionId: 'skills' })], []);
  // Forward to an entry of the same section keeps the open ones.
  assert.deepEqual([...entriesAfterBack(open('a'), section, item)], ['a']);
});
