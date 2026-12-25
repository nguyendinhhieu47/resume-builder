import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveSourceImports, stubBrowser } from '../../../../lib/workspace/__tests__/stub-browser.ts';
import { overview } from './samples.ts';

resolveSourceImports();
const here = await import('../credits-channel.ts');
const otherTab = (await import(`../credits-channel.ts?${'other-tab'}`)) as typeof here;

/** Messages between channels arrive a little later. */
const arrive = () => new Promise((resolve) => setTimeout(resolve, 50));

test('a tab hears the balance another one has read, and not its own', async (t) => {
  stubBrowser(t);
  const heard: Array<[string, number]> = [];
  const stop = here.subscribeSharedCredits((userId, { free }) => heard.push([userId, free]));
  try {
    here.shareCredits('ann', overview({ free: 1 }));
    await arrive();
    // It would count as newer than a reading that is on its way.
    assert.deepEqual(heard, []);
    otherTab.shareCredits('ann', overview({ free: 2 }));
    await arrive();
    assert.deepEqual(heard, [['ann', 2]]);
  } finally {
    stop();
  }
});
