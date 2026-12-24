import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import { resolveSourceImports, stubBrowser, type StubBrowser } from '../../workspace/__tests__/stub-browser.ts';

resolveSourceImports();
const { ensureSession } = await import('../ensure-session.ts');
const { continueAsGuest, endedAccountId } = await import('../ended-session.ts');
const { ApiError, apiClient } = await import('../../api-client.ts');
const repo = await import('../../workspace/documents-repo.ts');
const { createWorkOwner } = await import('../../workspace/work-owner.ts');
const storage = await import('../../workspace/storage.ts');

const ANN = { id: 'ann', rememberMe: true };
const BOB = { id: 'bob', rememberMe: true };
const letter = { docType: 'cover_letter', title: 'Thư', content: { greeting: 'Chào' } as never } as const;
const code = (status: number, value: string) => (error: unknown) =>
  error instanceof ApiError && error.status === status && error.code === value;

beforeEach(() => continueAsGuest());

/** Starts guest sessions; everything else is up to the test. */
function withGuests(browser: StubBrowser, respond: StubBrowser['respond']) {
  browser.respond = (method, path, body) => {
    if (path !== '/api/auth/guest') return respond(method, path, body);
    browser.signIn({ id: 'guest-1', isAnonymous: true });
    return { status: 201, body: { user: { id: 'guest-1' } } };
  };
}

test('no guest is started where a signed-in session has just ended', async (t) => {
  const browser = stubBrowser(t);
  withGuests(browser, () => ({ status: 401, body: { code: 'UNAUTHORIZED' } }));
  browser.signIn(ANN);
  await ensureSession();
  browser.signIn(null);

  assert.equal(endedAccountId(), 'ann');
  await assert.rejects(ensureSession(), code(401, 'SESSION_ENDED'));
  await assert.rejects(repo.createWorkspaceDocument(letter), code(401, 'SESSION_ENDED'));
  await assert.rejects(repo.saveWorkspaceDocument('doc-1', { content: letter.content }), code(401, 'SESSION_ENDED'));
  assert.deepEqual(browser.requests, []);
  assert.equal(browser.local.length, 0, 'nothing was drafted as a guest');

  // Going on as a guest is a choice.
  continueAsGuest();
  assert.equal(await ensureSession(), true);
  assert.deepEqual(browser.requests, ['POST /api/auth/guest']);
});

test('signing in, as anyone, or signing out by choice ends that', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  createWorkOwner();
  browser.signIn(null);
  assert.equal(endedAccountId(), 'ann');
  browser.signIn(BOB);
  assert.equal(await ensureSession(), true);
  browser.signIn(null);
  assert.equal(endedAccountId(), 'bob');
  storage.clearAllWorkspaceClientData();
  assert.equal(endedAccountId(), null);
});

test('somebody who never signed in here still gets a guest session', async (t) => {
  const browser = stubBrowser(t);
  withGuests(browser, () => ({ status: 200, body: {} }));
  assert.equal(await ensureSession(), true);
  // A guest whose session ran out goes on as another guest.
  browser.signIn(null);
  assert.equal(await ensureSession(), true);
  assert.equal(browser.requests.length, 2);
});

test('a request is not repeated for the account that signed in meanwhile', async (t) => {
  for (const failure of [401, 503, 'offline'] as const) {
    const browser = stubBrowser(t);
    browser.signIn(ANN);
    browser.respond = (_method, path) => {
      if (path === '/api/auth/refresh') return { status: 200 };
      browser.signIn(BOB);
      if (failure === 'offline') throw new TypeError('Failed to fetch');
      return { status: failure, body: {} };
    };
    await assert.rejects(
      apiClient('/documents', { method: 'POST', headers: { 'Idempotency-Key': 'k' }, body: {}, sleep: async () => {} }),
      code(401, 'SESSION_CHANGED'),
    );
    assert.equal(browser.requests.filter((request) => request.endsWith('/documents')).length, 1);
  }
});

test('the same person, or a guest who signed up, is sent again', async (t) => {
  for (const after of [{ ...ANN, rememberMe: false }, ANN]) {
    const browser = stubBrowser(t);
    browser.signIn(after === ANN ? { id: 'ann', isAnonymous: true } : ANN);
    let calls = 0;
    browser.respond = (_method, path) => {
      if (path === '/api/auth/refresh') browser.signIn(after);
      else calls += 1;
      return { status: calls === 1 && path !== '/api/auth/refresh' ? 401 : 200, body: { ok: true } };
    };
    assert.deepEqual(await apiClient('/documents', { method: 'POST', body: {} }), { ok: true });
  }
});

test('an answer that comes after another account signed in is not kept in that account', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  browser.respond = (_method, _path, body) => {
    browser.signIn(BOB);
    return { status: 201, body: { ...body, id: 'doc-ann', updatedAt: '2026-12-25T00:00:00.000Z' } };
  };
  await repo.createWorkspaceDocument(letter);
  assert.equal(browser.local.getItem('ezcv_user:bob:documents_v1'), null);

  browser.signIn(ANN);
  browser.respond = () => {
    browser.signIn(BOB);
    return { status: 200, body: { items: [{ id: 'doc-ann' }] } };
  };
  await repo.fetchWorkspaceDocuments();
  await browser.signIn(ANN);
  await repo.fetchWorkspaceDocumentById('doc-ann').catch(() => null);
  assert.equal(browser.local.getItem('ezcv_user:bob:documents_v1'), null);
});

test("a guest's work is not created in the account that signs in while the guest session starts", async (t) => {
  const browser = stubBrowser(t);
  browser.respond = (_method, path) => {
    if (path === '/api/auth/guest') browser.signIn(ANN);
    return { status: 201, body: { id: 'x' } };
  };
  await assert.rejects(repo.createWorkspaceDocument(letter), code(401, 'SESSION_CHANGED'));
  assert.deepEqual(browser.requests, ['POST /api/auth/guest']);
});

test('an unsent edit stays with the person whose session ended during the save', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  browser.respond = () => {
    browser.signIn(null);
    return { status: 401, body: { code: 'REFRESH_EXPIRED' } };
  };
  await assert.rejects(repo.saveWorkspaceDocument('doc-1', { content: { greeting: 'mới' } as never }));
  const kept = JSON.parse(browser.local.getItem('ezcv_user:ann:documents_v1') ?? '[]');
  assert.equal(kept[0]?.content.greeting, 'mới');
  assert.equal(browser.local.getItem('ezcv_guest:documents_v1'), null);
});
