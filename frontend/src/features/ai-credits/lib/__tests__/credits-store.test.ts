import assert from 'node:assert/strict';
import test from 'node:test';

import type { CreditsOverview } from '../../../../contracts/billing.contract.ts';
import { createCreditsStore } from '../credits-store.ts';
import { overview, refused } from './samples.ts';

function setup(userId: string | null = 'an') {
  const pending: Array<{ registered: boolean; resolve: (o: CreditsOverview) => void; reject: () => void }> = [];
  const shared: Array<[string, CreditsOverview]> = [];
  const who = { id: userId };
  const store = createCreditsStore({
    currentUserId: () => who.id,
    fetchOverview: (registered) =>
      new Promise((resolve, reject) => pending.push({ registered, resolve, reject: () => reject(new Error('x')) })),
    share: (id, seen) => shared.push([id, seen]),
  });
  store.setWatched(true);
  const answer = async (index: number, seen: CreditsOverview | 'fails') => {
    if (seen === 'fails') pending[index].reject();
    else pending[index].resolve(seen);
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  return { store, pending, shared, who, answer };
}

test('the first reader asks, the next ones share the answer', async () => {
  const { store, pending, answer } = setup();
  void store.sync();
  void store.sync();
  assert.equal(pending.length, 1);
  assert.equal(store.getSnapshot().overview, null);
  await answer(0, overview());
  assert.equal(store.getSnapshot().overview?.free, 3);
  void store.sync();
  assert.equal(pending.length, 1);
});

test('only the newest answer counts', async () => {
  const { store, answer } = setup();
  void store.refresh();
  void store.refresh();
  await answer(1, overview({ free: 2 }));
  await answer(0, overview({ free: 3 }));
  assert.equal(store.getSnapshot().overview?.free, 2);
});

test('a balance that cannot be read leaves no old number behind', async () => {
  const { store, answer } = setup();
  void store.refresh();
  await answer(0, overview());
  void store.refresh();
  await answer(1, 'fails');
  assert.deepEqual([store.getSnapshot().status, store.getSnapshot().overview], ['unavailable', null]);
});

test('what cannot change by an outage is kept: a server without EzCV AI, or without credits', async () => {
  for (const seen of [refused('AI_NOT_CONFIGURED', { configured: false }), overview({ unlimited: true })]) {
    const { store, answer } = setup();
    void store.refresh();
    await answer(0, seen);
    void store.refresh();
    await answer(1, 'fails');
    assert.equal(store.getSnapshot().overview, seen);
  }
});

test('ready waits for the reading that gives the free credits, and for nothing once it is there', async () => {
  const { store, pending, answer } = setup();
  let isReady = false;
  void store.ready().then(() => (isReady = true));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(isReady, false);
  await answer(0, overview());
  assert.equal(isReady, true);
  await store.ready();
  assert.equal(pending.length, 1);
});

test('after nobody has listened for a while the balance is read again', async () => {
  const { store, pending, answer } = setup();
  void store.sync();
  await answer(0, overview());
  store.setWatched(false);
  store.setWatched(true);
  void store.sync();
  assert.equal(pending.length, 2);
});

test('nobody sees the balance of the person before', async () => {
  const { store, pending, who, answer } = setup();
  void store.sync();
  await answer(0, overview());
  who.id = 'binh';
  assert.deepEqual([store.getSnapshot().overview, store.getSnapshot().isRegistered], [null, true]);
  who.id = null;
  assert.equal(store.getSnapshot().isRegistered, false);
  assert.equal(store.getSnapshot(), store.getSnapshot());
  void store.sync();
  assert.equal(pending.at(-1)?.registered, false);
  // An answer for the one who has left comes too late.
  who.id = 'chi';
  await answer(1, overview({ free: 9 }));
  assert.equal(store.getSnapshot().overview, null);
});

test('other tabs are told what changed, and do not tell it back', async () => {
  const { store, shared, answer } = setup();
  void store.refresh();
  await answer(0, overview());
  void store.refresh();
  await answer(1, overview());
  assert.equal(shared.length, 1);
  store.receive('an', overview({ free: 1 }));
  assert.equal(store.getSnapshot().overview?.free, 1);
  assert.equal(shared.length, 1);
  store.receive('binh', overview({ free: 9 }));
  assert.equal(store.getSnapshot().overview?.free, 1);
});

test('what another tab tells is newer than an answer still on its way', async () => {
  const { store, answer } = setup();
  void store.refresh();
  store.receive('an', overview({ free: 0 }));
  await answer(0, overview({ free: 1 }));
  assert.equal(store.getSnapshot().overview?.free, 0);
});
