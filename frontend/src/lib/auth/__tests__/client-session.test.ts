import assert from 'node:assert/strict';
import test from 'node:test';

import { registerSourceResolver, withBrowser } from '../../workspace/__tests__/browser-env.ts';

registerSourceResolver();
const { broadcastAccountChange, broadcastAuthEvent, subscribeAccountBroadcast, subscribeAuthBroadcast } =
  await import('../client-session.ts');

/** Long enough for a BroadcastChannel message to arrive. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

async function heard(act: () => void) {
  const session: string[] = [];
  let account = 0;
  await withBrowser('', async () => {
    Object.assign(window, { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} });
    const stops = [subscribeAuthBroadcast((kind) => session.push(kind)), subscribeAccountBroadcast(() => account++)];
    act();
    await settle();
    stops.forEach((stop) => stop());
  });
  return { session, account };
}

function fromAnotherTab(kind: string) {
  const channel = new BroadcastChannel('ezcv_auth');
  channel.postMessage({ kind, ts: Date.now(), from: 'another-tab' });
  channel.close();
}

test('the tab that signs out does not hear itself, which would send it to the sign-in page', async () => {
  assert.deepEqual((await heard(() => broadcastAuthEvent('logout'))).session, []);
});

test('a sign-out in another tab is heard', async () => {
  assert.deepEqual((await heard(() => fromAnotherTab('logout'))).session, ['logout']);
});

test('an account change makes the other tabs read the account again and is no sign-in or sign-out', async () => {
  assert.deepEqual(await heard(() => fromAnotherTab('account-changed')), { session: [], account: 1 });
  assert.deepEqual(await heard(broadcastAccountChange), { session: [], account: 0 });
});
