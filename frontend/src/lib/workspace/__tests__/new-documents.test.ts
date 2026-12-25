import assert from 'node:assert/strict';
import test, { beforeEach, type TestContext } from 'node:test';

import type { StoredDocumentRecord } from '../types.ts';
import { resolveSourceImports, skipRetryPauses, stubBrowser } from './stub-browser.ts';
import { offline, stubServer } from './stub-server.ts';

resolveSourceImports();
const repo = await import('../../workspace-store.ts');
const storage = await import('../storage.ts');
const { takeRefusedDocuments } = await import('../new-documents.ts');
const { noteGuestChoice, settleGuestWork } = await import('../guest-handover.ts');
const { continueAsGuest } = await import('../../auth/ended-session.ts');
const { ensureSession } = await import('../../auth/ensure-session.ts');
const { resolveMigratedDocumentId } = await import('../document-moves.ts');

const ANN = { id: 'ann', rememberMe: true };
const GUEST = { id: 'guest-0', isAnonymous: true };
const cv = (name: string) => ({ personalInfo: { fullName: name } }) as never;
const nameOf = (doc?: StoredDocumentRecord | null) =>
  (doc?.content as unknown as { personalInfo?: { fullName: string } })?.personalInfo?.fullName;
const make = (title: string, linkedResumeId?: string) =>
  repo.createWorkspaceDocument({
    docType: linkedResumeId ? 'cover_letter' : 'resume',
    title,
    linkedResumeId,
    content: cv(title),
  });
const titles = (docs: StoredDocumentRecord[]) => docs.map((doc) => doc.title).sort();
const scoped = (base: string, id: string) => storage.documentScopedKey(base, id);
const { documentTargetJd, documentVersions } = storage.WORKSPACE_KEYS;

beforeEach(() => {
  continueAsGuest();
  storage.clearAllWorkspaceClientData();
});

function setUp(t: TestContext) {
  skipRetryPauses(t);
  const browser = stubBrowser(t);
  return { browser, server: stubServer(browser) };
}

test('a CV made without a connection stays in the list and is sent when the server answers', async (t) => {
  const { server } = setUp(t);
  server.signIn(ANN);
  await make('Có sẵn');
  server.before = offline;
  const made = await make('Trên tàu');
  storage.writeScopedRaw(scoped(documentTargetJd, made.id), 'mô tả');
  storage.writeScopedJson(scoped(documentVersions, made.id), [{ id: 'v1', createdAt: made.createdAt }]);
  assert.deepEqual(titles(await repo.fetchWorkspaceDocuments()), ['Có sẵn', 'Trên tàu']);

  // The list can be read, but nothing new is taken yet.
  server.before = (method) => (method === 'POST' ? { status: 503 } : undefined);
  assert.deepEqual(titles(await repo.fetchWorkspaceDocuments()), ['Có sẵn', 'Trên tàu']);
  assert.deepEqual(titles(repo.getLocalDocuments()), ['Có sẵn', 'Trên tàu']);

  server.before = null;
  const listed = await repo.fetchWorkspaceDocuments();
  assert.deepEqual(titles(listed), ['Có sẵn', 'Trên tàu']);
  assert.deepEqual(titles(server.active('ann')), ['Có sẵn', 'Trên tàu']);
  const id = resolveMigratedDocumentId(made.id);
  assert.notEqual(id, made.id);
  assert.equal(listed.some((doc) => doc.id === id), true);
  assert.equal(storage.readScopedRaw(scoped(documentTargetJd, id)), 'mô tả');
  assert.equal(storage.readScopedJson<unknown[]>(scoped(documentVersions, id), []).length, 1);
  await repo.fetchWorkspaceDocuments();
  assert.equal(server.docs.size, 2);
});

test('a busy server is like no connection; a refusal is not', async (t) => {
  const { server } = setUp(t);
  server.signIn(ANN);
  for (const status of [503, 429]) {
    server.before = () => ({ status, body: {} });
    assert.equal(repo.serverUpdatedAtOf(await make(`Bận ${status}`)), null);
  }
  assert.equal(repo.getLocalDocuments().length, 2);
  for (const status of [400, 403, 500]) {
    server.before = () => ({ status, body: {} });
    await assert.rejects(make('Bị từ chối'));
  }
  assert.equal(repo.getLocalDocuments().length, 2);
});

test('a lost answer never makes a second document, also when the text was edited since', async (t) => {
  for (const isEdited of [false, true]) {
    const { server } = setUp(t);
    server.signIn(ANN);
    server.loseAnswer = (method) => method === 'POST';
    const made = await make('CV');
    assert.equal(server.docs.size, 1, 'the server had it all along');
    if (isEdited) {
      server.before = offline;
      await repo.saveWorkspaceDocument(made.id, { content: cv('Sửa sau') });
      server.before = null;
      await repo.fetchWorkspaceDocuments();
    }
    server.loseAnswer = null;
    await repo.fetchWorkspaceDocuments();
    assert.equal(server.docs.size, 1);
    assert.equal(nameOf([...server.docs.values()][0]), isEdited ? 'Sửa sau' : 'CV');
    assert.equal(repo.getLocalDocuments().length, 1);
    assert.equal(repo.getLocalDocuments()[0].localEdit, undefined);
  }
});

test('saving a CV that is only here creates it with the newest text', async (t) => {
  const { server } = setUp(t);
  server.signIn(ANN);
  server.before = offline;
  const made = await make('CV');
  const lost = await repo.saveWorkspaceDocument(made.id, { content: cv('một') });
  assert.deepEqual([lost.source, lost.stored, lost.documentId], ['local', true, made.id]);
  server.before = null;
  const saved = await repo.saveWorkspaceDocument(made.id, { content: cv('hai') });
  assert.equal(saved.source, 'server');
  assert.equal(saved.documentId, resolveMigratedDocumentId(made.id));
  assert.equal(nameOf(server.docs.get(saved.documentId)), 'hai');
  assert.equal(server.docs.size, 1);
});

test('a letter keeps its link to a CV that was made without a connection too', async (t) => {
  const { server } = setUp(t);
  server.signIn(ANN);
  server.before = offline;
  const resume = await make('CV');
  await make('Thư', resume.id);
  server.before = null;
  await repo.fetchWorkspaceDocuments();
  const [sentCv, letter] = [...server.docs.values()];
  assert.deepEqual([sentCv.title, letter.title, letter.linkedResumeId], ['CV', 'Thư', sentCv.id]);
});

test('a full browser does not say that it kept a document', async (t) => {
  const { browser, server } = setUp(t);
  server.signIn(ANN);
  server.before = offline;
  browser.local.setItem = () => {
    throw new Error('QuotaExceededError');
  };
  await assert.rejects(make('CV'));
});

test('an edit of a document that was deleted elsewhere stays in this browser', async (t) => {
  const { server } = setUp(t);
  server.signIn(ANN);
  const { id } = await make('CV');
  server.before = offline;
  await repo.saveWorkspaceDocument(id, { content: cv('chưa gửi') });
  server.before = null;
  server.docs.clear();
  assert.deepEqual(await repo.fetchWorkspaceDocuments(), []);
  assert.equal(nameOf(repo.getLocalDocuments()[0]), 'chưa gửi');
});

test('a guest with more than five documents keeps the ones the server has no room for', async (t) => {
  const { browser, server } = setUp(t);
  server.before = offline;
  for (let number = 1; number <= 7; number++) await make(`CV ${number}`);
  const all = titles(repo.getLocalDocuments());
  assert.equal(all.length, 7);

  server.before = null;
  assert.equal(await ensureSession(), true);
  const user = server.active('guest-1');
  assert.equal(user.length, 5);
  assert.equal(browser.requests.filter((request) => request === 'POST /api/v1/documents').length, 5);
  for (let load = 0; load < 2; load++) {
    assert.deepEqual(titles(await repo.fetchWorkspaceDocuments()), all);
    assert.deepEqual(titles(repo.getLocalDocuments()), all);
  }

  // One is deleted: there is room for another.
  server.docs.delete(user[0].id);
  assert.equal((await repo.fetchWorkspaceDocuments()).length, 6);
  assert.equal(server.active('guest-1').length, 5);
});

test('an import whose answers are lost does not import twice', async (t) => {
  const { server } = setUp(t);
  server.before = offline;
  await make('Một');
  await make('Hai');
  server.before = null;
  server.loseAnswer = (method, path) => method === 'POST' && path.endsWith('/documents');
  await ensureSession();
  server.loseAnswer = null;
  await repo.fetchWorkspaceDocuments();
  assert.deepEqual(titles([...server.docs.values()]), ['Hai', 'Một']);
});

test('the documents of a guest whose session ran out go on with the next guest, once', async (t) => {
  const { server } = setUp(t);
  server.signIn(GUEST);
  await ensureSession();
  await make('CV');
  server.signIn(null);
  await repo.fetchWorkspaceDocuments();
  await ensureSession();
  await repo.fetchWorkspaceDocuments();
  const next = [...server.docs.values()].filter((doc) => doc.userId !== GUEST.id);
  assert.deepEqual(titles(next), ['CV']);
  assert.equal(repo.getLocalDocuments().length, 1);
});

test('a letter made online links to the CV that is sent for it', async (t) => {
  const { server } = setUp(t);
  server.signIn(ANN);
  server.before = offline;
  const resume = await make('CV');
  server.before = null;
  const letter = await make('Thư', resume.id);
  assert.equal(letter.linkedResumeId, resolveMigratedDocumentId(resume.id));
  assert.equal(server.docs.size, 2);
});

test('the short list for pickers has the documents that are only here too', async (t) => {
  const { server } = setUp(t);
  server.signIn(ANN);
  await make('Trên máy chủ');
  server.before = (method) => (method === 'POST' ? { status: 503 } : undefined);
  await make('Chỉ ở đây');
  const summaries = await repo.fetchWorkspaceDocumentSummaries();
  assert.deepEqual(summaries.map((doc) => doc.title), ['Chỉ ở đây', 'Trên máy chủ']);
});

/** The server takes the document and its answer is lost. */
async function makeUnanswered(server: ReturnType<typeof stubServer>, title: string) {
  server.loseAnswer = (method) => method === 'POST';
  const doc = await make(title);
  server.loseAnswer = null;
  return doc;
}

test('a document the server has under its slug is the same one, whoever asks and however late', async (t) => {
  for (const isEdited of [false, true]) {
    for (const wait of ['merge', 'a day'] as const) {
      const { server } = setUp(t);
      server.signIn(wait === 'merge' ? GUEST : ANN);
      const doc = await makeUnanswered(server, 'Một');
      if (isEdited) {
        server.before = offline;
        await repo.saveWorkspaceDocument(doc.id, { content: cv('sửa sau') });
        server.before = null;
      }
      if (wait === 'merge') {
        noteGuestChoice(true);
        server.merge(GUEST.id, ANN.id);
        server.signIn(ANN);
        settleGuestWork();
      } else server.forgetKeys();
      // The database keeps the keys of an object in its own order.
      for (const [id, item] of server.docs) {
        server.docs.set(id, JSON.parse(JSON.stringify(item, Object.keys(item).sort().concat('personalInfo', 'fullName'))));
      }

      const listed = await repo.fetchWorkspaceDocuments();
      const [stored] = server.active('ann');
      assert.equal(server.docs.size, 1, `${wait} ${isEdited}`);
      assert.deepEqual(listed.map((item) => [item.id, nameOf(item)]), [[stored.id, isEdited ? 'sửa sau' : 'Một']]);
      assert.equal(nameOf(stored), isEdited ? 'sửa sau' : 'Một');
      const saved = await repo.saveWorkspaceDocument(doc.id, { content: cv('lưu tiếp') });
      assert.equal(saved.source, 'server');
      storage.clearAllWorkspaceClientData();
    }
  }
});

test('another document under the same slug stays, and this one gets a slug of its own', async (t) => {
  for (const isTrashed of [false, true]) {
    const { server } = setUp(t);
    server.signIn(ANN);
    const doc = await makeUnanswered(server, 'Một');
    server.forgetKeys();
    const [taken] = server.active('ann');
    server.docs.set(taken.id, isTrashed ? { ...taken, deletedAt: taken.createdAt } : { ...taken, content: cv('sửa ở nơi khác') });
    const listed = await repo.fetchWorkspaceDocuments();
    assert.deepEqual(listed.map(nameOf).sort(), isTrashed ? ['Một'] : ['Một', 'sửa ở nơi khác']);
    assert.equal(server.docs.size, 2);
    assert.notEqual(server.docs.get(resolveMigratedDocumentId(doc.id))?.slug, taken.slug);
    storage.clearAllWorkspaceClientData();
  }
});

test('a list that was asked for before a document was sent does not lose it', async (t) => {
  const { server } = setUp(t);
  server.signIn(ANN);
  server.before = offline;
  await make('Trên tàu');
  server.before = null;
  const answer = globalThis.fetch;
  let release = () => {};
  const isReleased = new Promise<void>((resolve) => (release = resolve));
  globalThis.fetch = async (...args) => {
    const response = await answer(...args);
    globalThis.fetch = answer;
    await isReleased;
    return response;
  };
  const late = repo.fetchWorkspaceDocuments();
  await new Promise((resolve) => setTimeout(resolve, 5));
  await repo.fetchWorkspaceDocuments();
  release();
  assert.deepEqual(titles(await late), ['Trên tàu']);
  assert.deepEqual(titles(repo.getLocalDocuments()), ['Trên tàu']);
});

test('two tabs that send the same CV with different texts take turns', async (t) => {
  const { browser, server } = setUp(t);
  // Made before there was a session, so it was never sent.
  server.before = offline;
  const made = await make('Trên tàu');
  server.before = null;
  server.signIn(GUEST);
  const key = 'ezcv_guest:documents_v1';
  const edited = browser.local.getItem(key)!.replace('"fullName":"Trên tàu"', '"fullName":"Sửa ở thẻ hai"');

  const tabs = [await import('../new-documents.ts'), await import(`${'../new-documents'}.ts?tab=2.ts`)];
  const first = tabs[0].sendNewDocument(made.id);
  // The other tab writes its edit without having seen that the first one is sending.
  browser.local.setItem(key, edited);
  const moves = await Promise.all([first, tabs[1].sendNewDocument(made.id)]);
  assert.equal(moves[0]?.to, moves[1]?.to);
  assert.deepEqual(server.active(GUEST.id).map(nameOf), ['Sửa ở thẻ hai']);
});

test('a save is not done while the server has another text than the one saved', async (t) => {
  const { browser, server } = setUp(t);
  server.before = offline;
  const made = await make('Trên tàu');
  server.before = null;
  server.signIn(GUEST);
  const key = 'ezcv_guest:documents_v1';
  const old = browser.local.getItem(key)!;
  browser.local.setItem(storage.LOCAL_MIGRATED_KEY, GUEST.id);

  let release = () => {};
  const otherTab = navigator.locks.request(`ezcv-send:${made.id}`, () => new Promise<void>((resolve) => (release = resolve)));
  const saving = repo.saveWorkspaceDocument(made.id, { content: cv('Sửa rồi') });
  await new Promise((resolve) => setTimeout(resolve, 20));
  // Another tab writes the list as it knew it.
  browser.local.setItem(key, old);
  release();
  await otherTab;
  const saved = await saving;
  assert.deepEqual([saved.source, nameOf(saved.document)], ['server', 'Sửa rồi']);
  assert.deepEqual(server.active(GUEST.id).map(nameOf), ['Sửa rồi']);
});

/** Three CVs made without a connection; the server's answer for the second is not a yes. */
async function threeWaiting(t: TestContext) {
  const { browser, server } = setUp(t);
  server.signIn(ANN);
  server.before = offline;
  for (const title of ['một', 'hai', 'ba']) await make(title);
  const posted: string[] = [];
  const respond = browser.respond;
  const refuseSecond = (answer: () => { status: number; body?: unknown }) => {
    server.before = null;
    posted.length = 0;
    browser.respond = (method, path, body, key) => {
      const { title } = body as { title?: string };
      if (method === 'POST' && title) posted.push(title);
      return method === 'POST' && title === 'hai' ? answer() : respond(method, path, body, key);
    };
  };
  return { server, posted, refuseSecond, sent: () => titles(server.active('ann')) };
}

test('one document the server fails at does not hold up the others, and is told about once', async (t) => {
  const { posted, refuseSecond, sent } = await threeWaiting(t);
  takeRefusedDocuments();
  refuseSecond(() => ({ status: 500 }));
  assert.deepEqual(titles(await repo.fetchWorkspaceDocuments()), ['ba', 'hai', 'một']);
  assert.deepEqual(sent(), ['ba', 'một']);
  assert.ok(posted.includes('hai'));
  assert.deepEqual(titles(takeRefusedDocuments()), ['hai']);
  await repo.fetchWorkspaceDocuments();
  assert.deepEqual(takeRefusedDocuments(), [], 'the next list does not say it again');
  // It goes through after all: nothing is left to tell.
  refuseSecond(() => ({ status: 422 }));
  await repo.fetchWorkspaceDocuments();
  assert.deepEqual(takeRefusedDocuments(), []);
});

test('no document is tried after the server is out of reach, or does not know the person', async (t) => {
  for (const answer of [offline, () => ({ status: 429 }), () => ({ status: 502 }), () => ({ status: 503 }), () => ({ status: 504 })]) {
    const { posted, refuseSecond, sent } = await threeWaiting(t);
    refuseSecond(answer);
    await repo.fetchWorkspaceDocuments();
    assert.equal(new Set(posted).size < 3, true, 'it stopped there');
    assert.equal(sent().length < 2, true);
    assert.deepEqual(takeRefusedDocuments(), []);
    storage.clearAllWorkspaceClientData();
  }
});
