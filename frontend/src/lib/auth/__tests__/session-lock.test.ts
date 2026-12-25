import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';

import { resolveSourceImports, stubBrowser } from '../../workspace/__tests__/stub-browser.ts';

resolveSourceImports();
const { apiClient, refreshClientSession } = await import('../../api-client.ts');
const { ensureSession } = await import('../ensure-session.ts');
const { continueAsGuest } = await import('../ended-session.ts');
const { guestRequestsDone } = await import('../session-lock.ts');
const { forgetGuestChoice, noteGuestChoice } = await import('../../workspace/guest-handover.ts');

const realNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator')!;
const GUEST = { id: 'guest-0', isAnonymous: true };
const ANN = { id: 'ann', rememberMe: true };
const tick = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));

/** The answers wait until `answer()`. */
function setUp(t: TestContext, { hasLocks }: { hasLocks: boolean }) {
  const browser = stubBrowser(t);
  continueAsGuest();
  if (!hasLocks) {
    Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
    t.after(() => void Object.defineProperty(globalThis, 'navigator', realNavigator));
  }
  const send = globalThis.fetch;
  let answer = () => {};
  const isAnswered = new Promise<void>((resolve) => (answer = resolve));
  t.after(() => answer());
  globalThis.fetch = async (...args) => {
    if (String(args[0]).startsWith('/api/auth/')) await isAnswered;
    return send(...args);
  };
  return { browser, answer };
}

for (const hasLocks of [true, false]) {
  const name = hasLocks ? 'with Web Locks' : 'in this tab without Web Locks';

  test(`a sign-in waits for a guest's refresh and new guest session on their way, ${name}`, async (t) => {
    for (const isRefresh of [true, false]) {
      const { browser, answer } = setUp(t, { hasLocks });
      browser.signIn(isRefresh ? GUEST : null);
      browser.respond = () => {
        // The answer carries the cookies: a refusal clears them, a new guest replaces them.
        browser.signIn(isRefresh ? null : { id: 'guest-1', isAnonymous: true });
        return isRefresh ? { status: 401, body: { code: 'REFRESH_EXPIRED' } } : { status: 201, body: {} };
      };
      const running = isRefresh ? refreshClientSession() : ensureSession();
      await tick();
      noteGuestChoice(true);
      let isDone = false;
      const waiting = guestRequestsDone().then(() => (isDone = true));
      await tick();
      assert.equal(isDone, false);
      answer();
      await waiting;
      await running;
      browser.signIn(ANN);
      await tick();
      assert.ok(document.cookie.includes('ann'), 'nothing comes after it');
      forgetGuestChoice();
    }
  });

  test(`a sign-in does not wait for ever, ${name}`, async (t) => {
    const { browser, answer } = setUp(t, { hasLocks });
    browser.signIn(GUEST);
    const running = refreshClientSession();
    await tick();
    const start = Date.now();
    await guestRequestsDone(30);
    assert.ok(Date.now() - start < 1000);
    answer();
    await running;
  });
}

test('during a sign-in a guest asks for no session, neither a new one nor their own again', async (t) => {
  const { browser, answer } = setUp(t, { hasLocks: true });
  answer();
  browser.signIn(GUEST);
  noteGuestChoice(true);
  assert.equal(await refreshClientSession(), 'unavailable');
  browser.signIn(null);
  assert.equal(await ensureSession(), false);
  assert.deepEqual(browser.requests, []);
  // Somebody with an account is not in the way.
  browser.signIn(ANN);
  browser.respond = () => ({ status: 200 });
  assert.equal(await refreshClientSession(), 'refreshed');
  forgetGuestChoice();
});

test('the sign-in page can count the guest’s documents after a sign-in that was interrupted', async (t) => {
  const { browser } = setUp(t, { hasLocks: true });
  browser.signIn(GUEST);
  browser.respond = () => ({ status: 200, body: { items: [] } });
  noteGuestChoice(true);
  await assert.rejects(apiClient('/documents?view=summary'), { code: 'SIGNING_IN' });
  assert.deepEqual(await apiClient('/documents?view=summary', { duringSignIn: true }), { items: [] });
  forgetGuestChoice();
});

test('two tabs that need a session at the same moment become one guest', async (t) => {
  const { browser, answer } = setUp(t, { hasLocks: true });
  answer();
  browser.signIn(null);
  let count = 0;
  browser.respond = (_method, path) => {
    if (path !== '/api/auth/guest') return { status: 200, body: {} };
    browser.signIn({ id: `guest-${++count}`, isAnonymous: true });
    return { status: 201, body: { user: { id: `guest-${count}` } } };
  };
  const otherTab = (await import(`../ensure-session.ts?${'other-tab'}`)) as { ensureSession: typeof ensureSession };
  assert.deepEqual(await Promise.all([ensureSession(), otherTab.ensureSession()]), [true, true]);
  assert.equal(count, 1);
});

test('a guest request without an answer does not stop the other tabs for ever', async (t) => {
  const { browser } = setUp(t, { hasLocks: true });
  browser.signIn(null);
  const timeout = AbortSignal.timeout;
  t.after(() => void (AbortSignal.timeout = timeout));
  AbortSignal.timeout = () => timeout.call(AbortSignal, 20);
  let count = 0;
  globalThis.fetch = (_input, init) =>
    new Promise((_resolve, reject) => {
      count += 1;
      init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
    });
  const otherTab = (await import(`../ensure-session.ts?${'waiting-tab'}`)) as { ensureSession: typeof ensureSession };
  const both = Promise.all([ensureSession(), otherTab.ensureSession()]);
  assert.deepEqual(await Promise.race([both, tick(1000).then(() => 'stuck')]), [false, false]);
  assert.equal(count, 2);
});
