import assert from 'node:assert/strict';
import test from 'node:test';

import type { AuthUser } from '../../../contracts/auth.contract.ts';
import { createAccountStore } from '../account-store.ts';
import type { ClientRefreshOutcome } from '../refresh-failure.ts';

const user = (over: Partial<AuthUser> = {}): AuthUser => ({
  id: 'u1',
  name: 'An',
  email: 'an@example.com',
  role: 'user',
  isAnonymous: false,
  createdAt: '2026-12-25T00:00:00Z',
  emailVerified: false,
  emailServiceEnabled: true,
  ...over,
});
const status = (code: number) => Object.assign(new Error('nope'), { status: code });

function setup(outcome: ClientRefreshOutcome = 'refreshed') {
  const calls: string[] = [];
  const pending: { resolve: (u: AuthUser) => void; reject: (e: Error) => void }[] = [];
  const session = { id: 'u1' as string | null };
  const store = createAccountStore({
    currentUserId: () => session.id,
    fetchMe: () => {
      calls.push('me');
      return new Promise<AuthUser>((resolve, reject) => pending.push({ resolve, reject }));
    },
    refresh: async () => {
      calls.push('refresh');
      return outcome;
    },
  });
  return { store, calls, pending, session };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test('without a registered session nothing is asked', async () => {
  const { store, calls, session } = setup();
  session.id = null;
  await store.load();
  assert.equal(store.getSnapshot().status, 'signed-out');
  assert.deepEqual(calls, []);
});

test('loads, and loads at the same time share one request', async () => {
  const { store, calls, pending } = setup();
  assert.equal(store.getSnapshot().status, 'loading');
  const both = Promise.all([store.load(), store.load()]);
  pending[0].resolve(user());
  await both;
  assert.deepEqual(calls, ['me']);
  assert.equal(store.getSnapshot().status, 'ready');
  assert.equal(store.getSnapshot(), store.getSnapshot());
});

test('an expired token is refreshed once', async () => {
  const { store, calls, pending } = setup();
  const loading = store.load();
  pending[0].reject(status(401));
  await settle();
  pending[1].resolve(user());
  await loading;
  assert.deepEqual(calls, ['me', 'refresh', 'me']);
  assert.equal(store.getSnapshot().status, 'ready');
});

test('a refused refresh means signed out', async () => {
  const { store, pending } = setup('refused');
  const loading = store.load();
  pending[0].reject(status(401));
  await loading;
  assert.equal(store.getSnapshot().status, 'signed-out');
});

test('an outage keeps the account already shown', async () => {
  const { store, pending } = setup();
  let loading = store.load();
  pending[0].reject(status(503));
  await loading;
  assert.equal(store.getSnapshot().status, 'unavailable');

  loading = store.load();
  pending[1].resolve(user());
  await loading;
  loading = store.load();
  pending[2].reject(status(503));
  await loading;
  assert.equal(store.getSnapshot().status, 'ready');
});

test('a reload asks again, and an answer from before it is dropped', async () => {
  const { store, pending } = setup();
  const before = store.load();
  const after = store.reload();
  pending[1].resolve(user({ emailVerified: true }));
  await after;
  pending[0].resolve(user());
  await before;
  assert.equal(store.getSnapshot().account?.emailVerified, true);
});

test('update merges what a call returned, over a request still running', async () => {
  const { store, pending } = setup();
  const first = store.load();
  pending[0].resolve(user({ pendingEmail: 'new@example.com' }));
  await first;
  const stale = store.load();
  store.update(user({ emailVerified: true }));
  pending[1].resolve(user());
  await stale;
  assert.equal(store.getSnapshot().account?.emailVerified, true);
  assert.equal(store.getSnapshot().account?.pendingEmail, 'new@example.com');
});

test('another account in this browser never shows the previous one', async () => {
  const { store, pending, session } = setup();
  const loading = store.load();
  pending[0].resolve(user());
  await loading;
  session.id = 'u2';
  assert.deepEqual(store.getSnapshot(), { status: 'loading', account: null });
  // An answer for the earlier account that arrives now is not shown either.
  const late = store.load();
  pending[1].resolve(user());
  await late;
  assert.equal(store.getSnapshot().account, null);
});

test('a late update for the previous account does not replace the present one', async () => {
  const { store, pending, session } = setup();
  session.id = 'u2';
  const loading = store.load();
  pending[0].resolve(user({ id: 'u2' }));
  await loading;
  store.update(user({ emailVerified: true }));
  assert.equal(store.getSnapshot().account?.id, 'u2');
  session.id = null;
  store.update(user());
  assert.equal(store.getSnapshot().status, 'signed-out');
});

test('sync asks only when the signed-in person changed', async () => {
  const { store, calls, pending, session } = setup();
  const loading = store.load();
  pending[0].resolve(user());
  await loading;
  await store.sync();
  assert.equal(calls.length, 1);

  session.id = 'u2';
  const other = store.sync();
  assert.equal(calls.length, 2);
  pending[1].resolve(user({ id: 'u2' }));
  await other;
  assert.equal(store.getSnapshot().account?.id, 'u2');

  session.id = null;
  let told = 0;
  store.subscribe(() => told++);
  await store.sync();
  await store.sync();
  assert.equal(calls.length, 2);
  assert.equal(told, 1);
  assert.equal(store.getSnapshot().status, 'signed-out');
});
