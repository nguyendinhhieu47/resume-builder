/** For whom a review or a draft is asked: whoever has the document open, or nobody. */

import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import { resolveSourceImports, skipRetryPauses, stubBrowser, type StubBrowser } from '../../../../lib/workspace/__tests__/stub-browser.ts';
import { overview } from './samples.ts';

resolveSourceImports();
const { askAi } = await import('../ask-ai.ts');
const { updateAiSettings } = await import('../../../../lib/ai/ai-settings-store.ts');
const { continueAsGuest } = await import('../../../../lib/auth/ended-session.ts');
const { WORKSPACE_KEYS, writeScopedJson } = await import('../../../../lib/workspace/storage.ts');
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
    assert.deepEqual(answer, { ok: false, failure: { code, provider: 'builtin', resumesAt: null, credit: undefined, seen: null } });
  }
  assert.deepEqual(browser.requests, []);
});

/** Ann with EzCV AI. `answer` is what the AI's address says; the history has `reason` for this request. */
function withEzcv(browser: StubBrowser, answer: () => { status: number; body?: unknown }, reason: string) {
  browser.signIn(ANN);
  updateAiSettings({ provider: 'ezcv' });
  let heldAt = '';
  browser.respond = (_method, path) => {
    const headers = { Date: new Date().toUTCString() };
    if (path.endsWith('/billing/credits')) return { status: 200, body: overview({ free: 2 }), headers };
    if (path.endsWith('/billing/history')) {
      const row = { id: 'h', reason, kind: 'free', delta: -1, createdAt: heldAt, pack: null, orderCode: null, feature: 'review' };
      return { status: 200, body: { items: [row], nextCursor: null }, headers };
    }
    heldAt = new Date().toISOString();
    return answer();
  };
  return createWorkOwner();
}

test('an answer of the templates from another AI is a failure', async (t) => {
  const browser = stubBrowser(t);
  let provider = '';
  const owner = withEzcv(browser, () => ({ status: 200, body: { provider, credit: 'returned', result: 'I am …' } }), 'return');
  for (const [path, name] of [['/ai/review', 'builtin'], ['/ai/assist', 'builtin-ats-xyz']] as const) {
    provider = name;
    const answer = await askAi(path, {}, owner);
    assert.ok(!answer.ok);
    const { code, credit, provider: asked } = answer.failure;
    assert.deepEqual([code, credit, asked], ['AI_FAILED', 'returned', 'ezcv']);
  }

  updateAiSettings({ provider: 'builtin' });
  assert.equal((await askAi('/ai/review', {}, owner)).ok, true);
});

test('the AI is the one that is stored now, also when another tab has changed it', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  updateAiSettings({ provider: 'openai' });
  writeScopedJson(WORKSPACE_KEYS.aiSettings, { provider: 'ollama', model: 'qwen', baseUrl: 'https://o.example.com' });
  let asked: unknown[] = [];
  browser.respond = (_method, _path, { provider, model }) => {
    asked = [provider, model];
    return { status: 200, body: { provider } };
  };
  await askAi('/ai/review', {}, createWorkOwner());
  assert.deepEqual(asked, ['ollama', 'qwen']);
});

test('a draft without any text is a failure that says what became of the credit', async (t) => {
  for (const result of [undefined, 7, ' ']) {
    const body = { provider: 'ezcv', credit: 'spent', result };
    const owner = withEzcv(stubBrowser(t), () => ({ status: 200, body }), 'hold');
    const answer = await askAi('/ai/assist', {}, owner);
    assert.ok(!answer.ok);
    assert.deepEqual([answer.failure.code, answer.failure.credit], ['UNEXPECTED_ANSWER', 'spent']);
  }
});

test('when no word came about the credit, the history is asked and not the balance', async (t) => {
  skipRetryPauses(t);
  const lost = () => {
    throw new TypeError('Failed to fetch');
  };
  for (const answer of [lost, () => ({ status: 500, body: {} })]) {
    const owner = withEzcv(stubBrowser(t), answer, 'return');
    const failed = await askAi('/ai/review', {}, owner);
    assert.ok(!failed.ok);
    assert.equal(failed.failure.credit, 'checking');
    assert.equal(await failed.later, 'returned');
  }
});
