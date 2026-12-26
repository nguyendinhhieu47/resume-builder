import assert from 'node:assert/strict';
import test from 'node:test';

import { memoryStorage } from '../../workspace/__tests__/stub-browser.ts';
import { MASCOT_KEY } from '../../workspace/storage.ts';
import { NEW_HERE, createMascotMemory } from '../memory.ts';

test('it remembers across pages, and tells who listens', () => {
  const storage = memoryStorage();
  const first = createMascotMemory(() => storage);
  let told = 0;
  first.subscribe(() => told++);
  first.update({ address: 'sister' });
  first.update({ hasMet: true });
  assert.equal(told, 2);
  assert.deepEqual(createMascotMemory(() => storage).getSnapshot(), {
    hasMet: true,
    address: 'sister',
    isHidden: false,
  });
});

test('damaged or foreign values count as nothing', () => {
  for (const raw of ['', '{', 'null', '[]', '{"hasMet":"yes","address":"uncle","isHidden":1}']) {
    const storage = memoryStorage();
    storage.setItem(MASCOT_KEY, raw);
    assert.deepEqual(createMascotMemory(() => storage).getSnapshot(), NEW_HERE, raw);
  }
});

test('blocked storage: it still works until the page is left', () => {
  const memory = createMascotMemory(() => {
    throw new Error('blocked');
  });
  memory.update({ address: 'brother' });
  memory.update({ hasMet: true });
  assert.deepEqual(memory.getSnapshot(), { hasMet: true, address: 'brother', isHidden: false });
});

test('the snapshot is the same object until something changes', () => {
  const memory = createMascotMemory(memoryStorage);
  assert.equal(memory.getSnapshot(), memory.getSnapshot());
});

test('what another tab stored meanwhile is not lost', () => {
  const storage = memoryStorage();
  const [here, elsewhere] = [createMascotMemory(() => storage), createMascotMemory(() => storage)];
  here.getSnapshot();
  elsewhere.update({ address: 'brother' });
  here.update({ hasMet: true });
  assert.deepEqual(here.getSnapshot(), { hasMet: true, address: 'brother', isHidden: false });
});

test('forgetting reads the storage again: empty, or already the next person\'s', () => {
  const storage = memoryStorage();
  const memory = createMascotMemory(() => storage);
  memory.update({ hasMet: true, address: 'brother' });
  storage.setItem(MASCOT_KEY, JSON.stringify({ ...NEW_HERE, address: 'sister' }));
  memory.forget();
  assert.deepEqual(memory.getSnapshot(), { ...NEW_HERE, address: 'sister' });
  storage.removeItem(MASCOT_KEY);
  memory.forget();
  assert.deepEqual(memory.getSnapshot(), NEW_HERE);
});
