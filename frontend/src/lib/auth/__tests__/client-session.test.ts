import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveSourceImports, stubBrowser } from '../../workspace/__tests__/stub-browser.ts';

resolveSourceImports();
const here = await import('../client-session.ts');
const otherTab = (await import(`../client-session.ts?${'other-tab'}`)) as typeof here;

/** Messages between channels arrive a little later. */
const arrive = () => new Promise((resolve) => setTimeout(resolve, 50));

type Test = Parameters<typeof stubBrowser>[0];

/** What this tab hears while `action` runs. An open channel would keep the test from ending. */
async function heardDuring(t: Test, action: () => void) {
  stubBrowser(t);
  Object.assign(window, { addEventListener: () => {}, removeEventListener: () => {} });
  const session: string[] = [];
  let account = 0;
  const stops = [
    here.subscribeAuthBroadcast((kind) => session.push(kind)),
    here.subscribeAccountBroadcast(() => account++),
  ];
  try {
    action();
    await arrive();
  } finally {
    stops.forEach((stop) => stop());
  }
  return { session, account };
}

test('the tab that signs out does not hear itself, which would send it to the sign-in page', async (t) => {
  assert.deepEqual(await heardDuring(t, () => here.broadcastAuthEvent('logout')), { session: [], account: 0 });
});

test('a tab hears what another one did', async (t) => {
  assert.deepEqual(await heardDuring(t, () => otherTab.broadcastAuthEvent('logout')), { session: ['logout'], account: 1 });
});

test('news from a tab that still runs an older version is heard', async (t) => {
  const old = new BroadcastChannel('ezcv_auth');
  const heard = await heardDuring(t, () => old.postMessage({ kind: 'guest-reset', ts: 1 }));
  old.close();
  assert.deepEqual(heard.session, ['guest-reset']);
});

test('an account change makes the other tabs read the account again and is no sign-in or sign-out', async (t) => {
  assert.deepEqual(await heardDuring(t, () => otherTab.broadcastAccountChange()), { session: [], account: 1 });
  assert.deepEqual(await heardDuring(t, () => here.broadcastAccountChange()), { session: [], account: 0 });
});
