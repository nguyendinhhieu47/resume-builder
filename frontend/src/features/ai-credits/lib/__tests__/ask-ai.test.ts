/** For whom a review or a draft is asked: whoever has the document open, or nobody. */

import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import { resolveSourceImports, stubBrowser } from '../../../../lib/workspace/__tests__/stub-browser.ts';

resolveSourceImports();
const { askAi } = await import('../ask-ai.ts');
const { updateAiSettings } = await import('../../../../lib/ai/ai-settings-store.ts');
const { continueAsGuest } = await import('../../../../lib/auth/ended-session.ts');
const { createWorkOwner } = await import('../../../../lib/workspace/work-owner.ts');

const ANN = { id: 'ann', rememberMe: true };
const BOB = { id: 'bob', rememberMe: true };

beforeEach(() => continueAsGuest());

test('nothing is asked in the name of somebody else, or as a guest after the session has ended', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  // Chosen, so that no balance has to be read first.
  updateAiSettings({ provider: 'openai' });
  const owner = createWorkOwner();
  for (const [user, code] of [[BOB, 'SESSION_CHANGED'], [null, 'SESSION_ENDED']] as const) {
    browser.signIn(user);
    const answer = await askAi('/ai/review', {}, owner);
    assert.deepEqual(answer, { ok: false, failure: { code, resumesAt: null, credit: undefined, seen: null } });
  }
  assert.deepEqual(browser.requests, []);
});
