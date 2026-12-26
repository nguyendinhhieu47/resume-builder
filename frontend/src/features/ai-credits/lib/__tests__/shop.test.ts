import assert from 'node:assert/strict';
import test from 'node:test';

import type { Shop } from '../../../../contracts/billing.contract.ts';
import { createShopStore, donationToShow, shopMode } from '../shop.ts';
import { shop } from './samples-shop.ts';

test('what the shop can do here', () => {
  assert.equal(shopMode(shop()), 'open');
  assert.equal(shopMode(shop({ selling: false })), 'soon');
  assert.equal(shopMode(shop({ selling: false, resumesAt: '2026-12-31T17:00:00Z' })), 'paused');
  assert.equal(shopMode(shop({ configured: false, selling: false })), 'off');
  assert.equal(shopMode(shop({ unlimited: true, selling: false })), 'unlimited');
  // Without AI there is nothing that could be unlimited.
  assert.equal(shopMode(shop({ configured: false, unlimited: true, selling: false })), 'off');
});

test('the board for donations is there only while nothing can be bought and nobody knows until when', () => {
  const donation = { bank: 'MBBank', account: '0123456789', holder: 'NGUYEN VAN A', qrUrl: 'https://vietqr.app/img?acc=1' };
  const shown = (patch: Partial<Shop>) => donationToShow(shop({ donation, ...patch }));
  assert.equal(shown({ selling: false }), donation); // soon
  assert.equal(shown({ configured: false, selling: false }), donation); // off
  assert.equal(shown({ selling: false, resumesAt: '2026-12-31T17:00:00Z' }), null); // paused
  assert.equal(shown({ unlimited: true, selling: false }), null);
  assert.equal(shown({}), null); // open
  assert.equal(donationToShow(shop({ selling: false })), null); // no account
});

function setup() {
  const asked: Array<{ resolve: (value: Shop) => void; reject: (error: Error) => void }> = [];
  const store = createShopStore(() => new Promise<Shop>((resolve, reject) => asked.push({ resolve, reject })));
  return { asked, store };
}

test('two readers share one request', async () => {
  const { asked, store } = setup();
  const both = [store.load(), store.load()];
  assert.equal(asked.length, 1);
  assert.equal(store.getSnapshot().status, 'loading');
  asked[0].resolve(shop());
  await Promise.all(both);
  assert.equal(store.getSnapshot().status, 'ready');
  assert.equal(store.getSnapshot().shop?.packs.length, 3);
});

test('without an answer it says so, and a further try can succeed', async () => {
  const { asked, store } = setup();
  const seen: string[] = [];
  store.subscribe(() => seen.push(store.getSnapshot().status));
  const first = store.load();
  asked[0].reject(new Error('down'));
  await first;
  assert.deepEqual(store.getSnapshot(), { status: 'failed', shop: null });
  const second = store.load();
  assert.equal(store.getSnapshot().status, 'loading');
  asked[1].resolve(shop());
  await second;
  assert.deepEqual(seen, ['failed', 'loading', 'ready']);
});

test('prices that were read stay when a later reading fails', async () => {
  const { asked, store } = setup();
  const first = store.load();
  asked[0].resolve(shop());
  await first;
  const second = store.load();
  assert.equal(store.getSnapshot().status, 'ready');
  asked[1].reject(new Error('down'));
  await second;
  assert.equal(store.getSnapshot().status, 'ready');
});
