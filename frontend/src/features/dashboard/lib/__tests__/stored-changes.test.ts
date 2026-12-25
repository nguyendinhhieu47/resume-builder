/** The changer of the documents page over the real repository and a stub server. */

import assert from 'node:assert/strict';
import test, { beforeEach, type TestContext } from 'node:test';

import {
  resolveSourceImports,
  skipRetryPauses,
  stubBrowser,
} from '../../../../lib/workspace/__tests__/stub-browser.ts';
import { offline, stubServer } from '../../../../lib/workspace/__tests__/stub-server.ts';
import type { StoredChange } from '../action-result.ts';

resolveSourceImports();
const repo = await import('../../../../lib/workspace-store.ts');
const { clearAllWorkspaceClientData } = await import('../../../../lib/workspace/storage.ts');
const { resolveMigratedDocumentId } = await import('../../../../lib/workspace/document-moves.ts');
const { continueAsGuest } = await import('../../../../lib/auth/ended-session.ts');
const { ensureSession } = await import('../../../../lib/auth/ensure-session.ts');
const { createDocumentChanger } = await import('../document-changer.ts');
const { readServerDocument, sendChange } = await import('../send-change.ts');
const { createWorkOwner } = await import('../../../../lib/workspace/work-owner.ts');

const ANN = { id: 'ann', rememberMe: true };
const ACTIONS: StoredChange[] = [
  { type: 'trash' },
  { type: 'duplicate' },
  { type: 'rename', title: 'Mới' },
  { type: 'share', isPublic: true },
];

beforeEach(() => {
  continueAsGuest();
  clearAllWorkspaceClientData();
});

function setUp(t: TestContext) {
  skipRetryPauses(t);
  const browser = stubBrowser(t);
  const server = stubServer(browser);
  const shown = { active: [] as string[], trashed: [] as string[] };
  let owner: ReturnType<typeof createWorkOwner> | undefined;
  const load = async () => {
    owner = createWorkOwner();
    const active = await repo.fetchWorkspaceDocuments(false);
    shown.active = active.map((doc) => doc.title).sort();
    shown.trashed = (await repo.fetchWorkspaceDocuments(true)).map((doc) => doc.title).sort();
    return active;
  };
  const change = createDocumentChanger({
    ensureSession,
    resolveId: resolveMigratedDocumentId,
    send: (id, change: StoredChange) => sendChange(id, change, owner),
    load,
    onBusyChange: () => {},
  });
  const make = (title: string) =>
    repo.createWorkspaceDocument({ docType: 'resume', title, content: { personalInfo: { fullName: title } } as never });
  const assertIdsOnce = () => {
    const ids = repo.getLocalDocuments().map((doc) => doc.id);
    assert.equal(new Set(ids).size, ids.length);
  };
  return { browser, server, shown, load, change, make, assertIdsOnce };
}

test('a guest trashes one of two CVs without a server, which is back before the undo', async (t) => {
  const { server, shown, load, change, make, assertIdsOnce } = setUp(t);
  server.before = offline;
  await make('Giữ');
  const { id } = await make('Bỏ');
  const trashed = await change(id, { type: 'trash' });
  assert.equal(trashed.status, 'done');
  assert.deepEqual(shown, { active: ['Giữ'], trashed: ['Bỏ'] });

  server.before = null;
  const restored = await change(trashed.status === 'done' ? trashed.id : '', { type: 'restore' });
  assert.equal(restored.status, 'done');
  assert.deepEqual(shown, { active: ['Bỏ', 'Giữ'], trashed: [] });
  assert.deepEqual(server.active('guest-1').map((doc) => doc.title).sort(), ['Bỏ', 'Giữ']);
  await load();
  assert.deepEqual(shown.active, ['Bỏ', 'Giữ']);
  assertIdsOnce();
});

test('what a guest trashed here before the first online action stays in the trash', async (t) => {
  const { server, shown, change, make, assertIdsOnce } = setUp(t);
  server.before = offline;
  const { id } = await make('Giữ');
  await change((await make('Bỏ')).id, { type: 'trash' });
  server.before = null;
  assert.equal((await change(id, { type: 'rename', title: 'Đổi tên' })).status, 'done');
  assert.deepEqual(shown, { active: ['Đổi tên'], trashed: ['Bỏ'] });
  const [inTrash] = await repo.fetchWorkspaceDocuments(true);
  assert.equal((await change(inTrash.id, { type: 'restore' })).status, 'done');
  assert.deepEqual(shown, { active: ['Bỏ', 'Đổi tên'], trashed: [] });
  assertIdsOnce();
});

test('signed in with the whole API down nothing is done and nothing changes', async (t) => {
  const { server, change, make, load } = setUp(t);
  server.signIn(ANN);
  const { id } = await make('CV');
  const gone = await make('Đã bỏ');
  await change(gone.id, { type: 'trash' });
  await load();
  const before = repo.getLocalDocuments();
  for (const answer of [offline, () => ({ status: 503, body: { code: 'AUTH_UNAVAILABLE' } }), () => ({ status: 500 })]) {
    server.before = answer;
    for (const action of ACTIONS) {
      assert.equal((await change(id, action)).status, 'failed', action.type);
    }
    assert.equal((await change(gone.id, { type: 'restore' })).status, 'failed');
    assert.deepEqual(repo.getLocalDocuments(), before);
  }
});

test('signed in, the server confirms every action', async (t) => {
  const { server, shown, change, make, assertIdsOnce } = setUp(t);
  server.signIn(ANN);
  const { id } = await make('CV');
  for (const action of [ACTIONS[2], ACTIONS[3], ACTIONS[1], ACTIONS[0]]) {
    assert.equal((await change(id, action)).status, 'done', action.type);
    assertIdsOnce();
  }
  assert.deepEqual(shown, { active: ['Mới (Copy)'], trashed: ['Mới'] });
  assert.equal((await change(id, { type: 'restore' })).status, 'done');
  assert.deepEqual(shown, { active: ['Mới', 'Mới (Copy)'], trashed: [] });
  assertIdsOnce();
});

test('a restore the server refuses leaves the trashed copy as it is', async (t) => {
  const { server, shown, change, make } = setUp(t);
  server.signIn({ id: 'guest-0', isAnonymous: true });
  const { id } = await make('Bỏ');
  await change(id, { type: 'trash' });
  for (let number = 0; number < 5; number++) await make(`CV ${number}`);
  const before = repo.getLocalDocuments().find((doc) => doc.id === id);
  const result = await change(id, { type: 'restore' });
  assert.equal(result.status === 'failed' && (result.error as { code?: string }).code, 'GUEST_QUOTA_EXCEEDED');
  assert.deepEqual(repo.getLocalDocuments().find((doc) => doc.id === id), before);
  assert.deepEqual(shown.trashed, ['Bỏ']);
});

test('a list that is open when somebody else signs in changes nothing in their name', async (t) => {
  for (const isOnlyHere of [false, true]) {
    const { browser, server, load, change, make } = setUp(t);
    server.signIn(ANN);
    if (isOnlyHere) server.before = (method) => (method === 'POST' ? { status: 503 } : undefined);
    const { id } = await make('Của Ann');
    await load();
    server.before = null;
    const annOwner = createWorkOwner();
    const stored = browser.local.getItem('ezcv_user:ann:documents_v1');
    server.signIn({ id: 'bob', rememberMe: true });
    const before = browser.requests.length;
    for (const action of [...ACTIONS, { type: 'restore' } as const]) {
      assert.equal((await change(id, action)).status, 'signed-out', action.type);
    }
    await assert.rejects(readServerDocument(id, annOwner), { status: 401 });
    await assert.rejects(
      repo.createWorkspaceDocument({ docType: 'cover_letter', title: 'Thư', linkedResumeId: id, content: {} as never }, annOwner),
      { status: 401 },
    );
    assert.deepEqual(browser.requests.slice(before), []);
    assert.equal(browser.local.getItem('ezcv_user:ann:documents_v1'), stored);
    assert.equal(browser.local.getItem('ezcv_user:bob:documents_v1'), null);

    // The list is read again, for Bob.
    assert.deepEqual((await load()).length, 0);
    clearAllWorkspaceClientData();
  }
});

test('an answer to the one who asked is not stored for the one who is here by then', async (t) => {
  const { browser, server, load, make } = setUp(t);
  server.signIn(ANN);
  const { id } = await make('Của Ann');
  await load();
  const owner = createWorkOwner();
  const share = () => sendChange(id, { type: 'share', isPublic: true }, owner);
  const read = () => assert.rejects(readServerDocument(id, owner), { status: 401 });
  for (const ask of [share, read]) {
    server.signIn(ANN);
    const respond = browser.respond;
    browser.respond = (...args) => {
      const answer = respond(...args);
      server.signIn({ id: 'bob', rememberMe: true });
      return answer;
    };
    await ask();
    browser.respond = respond;
    assert.equal(browser.local.getItem('ezcv_user:bob:documents_v1'), null);
  }
});

test('a CV that is only here is sent for what the server has to do', async (t) => {
  for (const action of ACTIONS) {
    const { server, change, make } = setUp(t);
    server.signIn(ANN);
    server.before = offline;
    const { id } = await make('CV');
    server.before = null;
    const result = await change(id, action);
    assert.equal(result.status, 'done', action.type);
    const [doc] = [...server.docs.values()];
    assert.equal(result.status === 'done' && result.id, doc.id);
    assert.equal(Boolean(doc.deletedAt), action.type === 'trash');
    assert.equal(doc.isPublic, action.type === 'share');
    assert.equal(doc.title, action.type === 'rename' ? 'Mới' : 'CV');
    clearAllWorkspaceClientData();
  }
});

test('a CV that is only here can be renamed and trashed while the server is busy', async (t) => {
  const { server, shown, change } = setUp(t);
  server.signIn(ANN);
  server.before = (method) => (method === 'POST' ? { status: 503 } : undefined);
  const made = await repo.createWorkspaceDocument({ docType: 'resume', title: 'CV', content: {} as never });
  assert.equal((await change(made.id, { type: 'rename', title: 'Mới' })).status, 'done');
  assert.deepEqual(shown.active, ['Mới']);
  // The server may have it from the first try, so the trash waits for its answer.
  assert.equal((await change(made.id, { type: 'trash' })).status, 'failed');
  assert.deepEqual(shown.active, ['Mới']);
});

test('what the server confirmed is done, also when this browser is full', async (t) => {
  const { browser, server, change, make } = setUp(t);
  server.signIn(ANN);
  const { id } = await make('CV');
  const setItem = browser.local.setItem.bind(browser.local);
  browser.local.setItem = (key: string, value: string) => {
    if (key.includes('documents')) throw new Error('QuotaExceededError');
    setItem(key, value);
  };
  assert.equal((await change(id, { type: 'trash' })).status, 'done');
  assert.ok(server.docs.get(id)?.deletedAt);
  assert.equal((await change(id, { type: 'restore' })).status, 'done');
  assert.equal(server.docs.get(id)?.deletedAt, null);
});
