import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveSourceImports, stubBrowser } from '../../workspace/__tests__/stub-browser.ts';

resolveSourceImports();
const here = await import('../client-session.ts');
const otherTab = (await import(`../client-session.ts?${'other-tab'}`)) as typeof here;

/** Messages between channels arrive a little later. */
const arrive = () => new Promise((resolve) => setTimeout(resolve, 30));

type Test = Parameters<typeof stubBrowser>[0];

/** What this tab hears while `action` runs. An open channel would keep the test from ending. */
async function heardDuring(t: Test, action: () => void): Promise<string[]> {
  stubBrowser(t);
  Object.assign(window, { addEventListener: () => {}, removeEventListener: () => {} });
  const heard: string[] = [];
  const stop = here.subscribeAuthBroadcast((kind) => heard.push(kind));
  try {
    action();
    await arrive();
  } finally {
    stop();
  }
  return heard;
}

test('a tab does not take its own news for another tab’s', async (t) => {
  assert.deepEqual(await heardDuring(t, () => here.broadcastAuthEvent('logout')), []);
});

test('a tab hears what another one did', async (t) => {
  assert.deepEqual(await heardDuring(t, () => otherTab.broadcastAuthEvent('logout')), ['logout']);
});

test('news from a tab that still runs an older version is heard', async (t) => {
  const old = new BroadcastChannel('ezcv_auth');
  const heard = await heardDuring(t, () => old.postMessage({ kind: 'guest-reset', ts: 1 }));
  old.close();
  assert.deepEqual(heard, ['guest-reset']);
});
