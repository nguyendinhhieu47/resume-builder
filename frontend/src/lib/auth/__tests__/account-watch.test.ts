import assert from 'node:assert/strict';
import test from 'node:test';

import type { AuthUser } from '../../../contracts/auth.contract.ts';
import { createAccountStore } from '../account-store.ts';
import { createAccountWatch, type AccountListeners } from '../account-watch.ts';

function setUp() {
  const server = { verified: false, requests: 0 };
  const store = createAccountStore({
    currentUserId: () => 'u1',
    refresh: async () => 'refused',
    fetchMe: async () => {
      server.requests++;
      return { id: 'u1', isAnonymous: false, emailVerified: server.verified, emailServiceEnabled: true } as AuthUser;
    },
  });
  let listeners: AccountListeners | null = null;
  const watch = createAccountWatch(store, (next) => {
    listeners = next;
    return () => void (listeners = null);
  });
  const answered = () => new Promise((resolve) => setImmediate(resolve));
  return { server, store, watch, answered, listeners: () => listeners as AccountListeners };
}

test('between pages that keep listening, what is there will do', async () => {
  const { server, watch, answered } = setUp();
  const shell = watch(true);
  await answered();
  const dialog = watch(true);
  dialog();
  watch(true)();
  await answered();
  assert.equal(server.requests, 1);
  shell();
});

test('changed while nobody was listening: asks again, and does not show the old answer meanwhile', async () => {
  const { server, store, watch, answered } = setUp();
  const leave = watch(true);
  await answered();
  leave();
  // Confirmed in another tab while this one was in an editor.
  server.verified = true;
  assert.equal(store.getCurrentSnapshot().status, 'loading');
  watch(true);
  assert.equal(store.getCurrentSnapshot().status, 'loading');
  await answered();
  assert.equal(server.requests, 2);
  assert.equal(store.getCurrentSnapshot().account?.emailVerified, true);
});

test('leaving and coming back at once joins the request on its way', async () => {
  const { server, watch, answered } = setUp();
  watch(true)();
  watch(true);
  await answered();
  assert.equal(server.requests, 1);
});

test('coming back to the tab asks nothing when only hints are shown and there is nothing to confirm', async () => {
  const { server, watch, answered, listeners } = setUp();
  server.verified = true;
  watch(true);
  await answered();
  listeners().onReturn();
  await answered();
  assert.equal(server.requests, 1);
});

test('coming back to the tab asks while the address is unconfirmed, or while a page shows the account', async () => {
  const { server, watch, answered, listeners } = setUp();
  watch(true);
  await answered();
  listeners().onReturn();
  await answered();
  assert.equal(server.requests, 2);

  server.verified = true;
  const page = watch(false);
  await answered();
  listeners().onReturn();
  await answered();
  assert.equal(server.requests, 4);
  page();
  listeners().onReturn();
  await answered();
  assert.equal(server.requests, 4);
});

test('an answer that arrives while nobody is listening is not trusted by the next reader', async () => {
  const { server, store, watch, answered } = setUp();
  watch(true)();
  await answered();
  // Confirmed elsewhere after that answer, with nobody to hear of it.
  server.verified = true;
  assert.equal(store.getCurrentSnapshot().status, 'loading');
  watch(true);
  await answered();
  assert.equal(server.requests, 2);
  assert.equal(store.getCurrentSnapshot().account?.emailVerified, true);
});
