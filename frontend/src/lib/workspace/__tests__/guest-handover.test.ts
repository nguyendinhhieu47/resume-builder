import assert from 'node:assert/strict';
import test, { beforeEach, type TestContext } from 'node:test';

import { memoryStorage, resolveSourceImports, skipRetryPauses, stubBrowser } from './stub-browser.ts';
import { offline, stubServer } from './stub-server.ts';

resolveSourceImports();
const { forgetGuestChoice, noteGuestChoice, settleGuestWork } = await import('../guest-handover.ts');
const repo = await import('../../workspace-store.ts');
const apps = await import('../applications-repo.ts');
const storage = await import('../storage.ts');
const { resolveMigratedDocumentId } = await import('../document-moves.ts');
const { ensureSession } = await import('../../auth/ensure-session.ts');
const { continueAsGuest } = await import('../../auth/ended-session.ts');

const GUEST = { id: 'guest-0', isAnonymous: true };
/** Signing up turns the guest into the account; signing in merges the guest into another. */
const SIGNED_UP = { id: 'guest-0', rememberMe: true };
const ANN = { id: 'ann', rememberMe: true };
const cv = (name: string) => ({ personalInfo: { fullName: name } }) as never;
const make = (title: string) => repo.createWorkspaceDocument({ docType: 'resume', title, content: cv(title) });
const { activeDraft, coverLetterDraft, documentTargetJd, documentVersions, letterUnsent } = storage.WORKSPACE_KEYS;

beforeEach(() => {
  continueAsGuest();
  storage.clearAllWorkspaceClientData();
});

const guestKeys = (browser: ReturnType<typeof stubBrowser>) =>
  [browser.local, browser.session].flatMap((area) =>
    [...Array(area.length).keys()].map((index) => area.key(index)!).filter((key) => key.startsWith('ezcv_guest')),
  );

/** A guest with one CV on the server and one of everything that is only here. */
async function setUp(t: TestContext) {
  skipRetryPauses(t);
  const browser = stubBrowser(t);
  const server = stubServer(browser);
  server.signIn(GUEST);
  const stored = await make('Đã gửi');
  await repo.fetchWorkspaceDocuments();
  server.before = offline;
  await repo.saveWorkspaceDocument(stored.id, { content: cv('sửa sau'), expectedUpdatedAt: stored.updatedAt });
  const offlineCv = await make('Ngoại tuyến');
  const write = (key: string, value: unknown) => assert.ok(storage.writeScopedJson(key, value));
  storage.writeScopedRaw(storage.documentScopedKey(documentTargetJd, offlineCv.id), 'mô tả việc');
  write(storage.documentScopedKey(documentVersions, stored.id), [{ id: 'v1' }]);
  write(storage.documentScopedKey(letterUnsent, 'thu'), [{ id: 'u1' }]);
  write(`${coverLetterDraft}:new:n1`, { id: 'n1', isNew: true, pending: true });
  write(activeDraft, { id: stored.id, title: 'Đã gửi', content: cv('gõ dở'), unsent: true, serverUpdatedAt: stored.updatedAt });
  apps.getLocalApplications();
  browser.signIn(null);
  await apps.createJobApplication({ company: 'Cty A', position: 'Kế toán', status: 'saved', resumeId: offlineCv.id } as never);
  browser.signIn(GUEST);
  /** As the server does it. */
  const become = (user: typeof ANN, isMerged: boolean) => {
    for (const [id, doc] of server.docs) {
      if (doc.userId !== GUEST.id) continue;
      if (isMerged) server.docs.set(id, { ...doc, userId: user.id });
      else server.docs.delete(id);
    }
    server.signIn(user);
    server.before = null;
  };
  return { browser, server, stored, offlineCv, become };
}

for (const [name, user] of [['signing up', SIGNED_UP], ['signing in with the box ticked', ANN]] as const) {
  test(`${name} takes along what only this browser has`, async (t) => {
    const { browser, server, stored, offlineCv, become } = await setUp(t);
    noteGuestChoice(true);
    become(user, true);
    settleGuestWork();
    assert.deepEqual(guestKeys(browser), []);

    const draft = storage.readScopedJson<{ content?: unknown }>(activeDraft, {});
    assert.deepEqual(draft.content, cv('gõ dở'));
    assert.ok(storage.readScopedRaw(`${coverLetterDraft}:new:n1`));
    assert.ok(storage.readScopedRaw(`${letterUnsent}:thu`));
    assert.ok(storage.readScopedRaw(`${documentVersions}:${stored.id}`));

    const listed = await repo.fetchWorkspaceDocuments();
    assert.deepEqual(listed.map((doc) => doc.title).sort(), ['Ngoại tuyến', 'Đã gửi']);
    assert.deepEqual(listed.find((doc) => doc.id === stored.id)?.content, cv('sửa sau'));
    const id = resolveMigratedDocumentId(offlineCv.id);
    assert.equal(server.docs.get(id)?.userId, user.id);
    assert.equal(storage.readScopedRaw(`${documentTargetJd}:${id}`), 'mô tả việc');

    const { items } = await apps.loadJobApplications();
    assert.deepEqual(items.map((item) => item.company), ['Cty A'], 'without the samples');
    assert.deepEqual(server.applications.map((item) => [item.userId, item.resumeId]), [[user.id, id]]);
    assert.equal((await apps.loadJobApplications()).items.length, 1);
  });
}

test('without the box everything is deleted, as the page says', async (t) => {
  const { browser, become } = await setUp(t);
  noteGuestChoice(false);
  become(ANN, false);
  settleGuestWork();
  assert.deepEqual(guestKeys(browser), []);
  assert.deepEqual(await repo.fetchWorkspaceDocuments(), []);
  assert.deepEqual((await apps.loadJobApplications()).items, []);
  assert.equal(storage.readScopedRaw(activeDraft), null);
});

test('nothing moves and nothing is deleted without a choice, or after a refused sign-in', async (t) => {
  const { browser, become } = await setUp(t);
  noteGuestChoice(true);
  // Nobody is signed in yet.
  settleGuestWork();
  forgetGuestChoice();
  const before = guestKeys(browser);
  become(ANN, false);
  settleGuestWork();
  assert.deepEqual(guestKeys(browser), before);
  // Signed in where there was nothing to ask about.
  noteGuestChoice(null);
  settleGuestWork();
  assert.deepEqual(guestKeys(browser), before);
  assert.deepEqual(await repo.fetchWorkspaceDocuments(), []);
});

test('in shared computer mode each tab moves or deletes its own part', async (t) => {
  for (const kept of [true, false]) {
    const browser = stubBrowser(t);
    const server = stubServer(browser);
    server.before = offline;
    const tabs = [browser.session, memoryStorage()];
    for (const [index, tab] of tabs.entries()) {
      browser.session = tab;
      storage.setSharedPcMode(true);
      await make(`CV ${index}`);
    }
    browser.session = tabs[0];
    noteGuestChoice(kept);
    server.before = null;
    server.signIn({ id: 'ann' });
    settleGuestWork();
    browser.session = tabs[1];
    settleGuestWork();
    const listed = await repo.fetchWorkspaceDocuments();
    assert.deepEqual(listed.map((doc) => doc.title), kept ? ['CV 1'] : []);
    // Once: what a guest makes in this tab after that is not covered by the choice.
    browser.signIn(null);
    continueAsGuest();
    storage.setSharedPcMode(true);
    assert.ok(storage.writeScopedRaw(activeDraft, '{"id":"x"}'));
    server.signIn({ id: 'ann' });
    settleGuestWork();
    assert.ok(guestKeys(browser).some((key) => key.includes(activeDraft)));
    for (const tab of tabs) tab.clear();
    storage.clearAllWorkspaceClientData();
    continueAsGuest();
  }
});

test('the account keeps its own work; two unsent CV drafts are both kept', async (t) => {
  const { browser, stored, server, become } = await setUp(t);
  noteGuestChoice(true);
  become(ANN, true);
  const own = { id: 'cua-ann', title: 'Của Ann', content: cv('Ann'), unsent: true };
  storage.writeScopedJson(activeDraft, own);
  settleGuestWork();
  assert.deepEqual(storage.readScopedJson(activeDraft, null), own);
  const mine = repo.getLocalDocuments().find((doc) => doc.id === stored.id);
  assert.deepEqual([mine?.content, mine?.localEdit?.serverUpdatedAt], [cv('gõ dở'), stored.updatedAt]);
  assert.deepEqual(guestKeys(browser), []);
  assert.ok(server);
});

test('what does not fit stays the guest\'s and moves at the next visit', async (t) => {
  const { browser, become } = await setUp(t);
  noteGuestChoice(true);
  become(ANN, true);
  const setItem = browser.local.setItem.bind(browser.local);
  browser.local.setItem = (key: string, value: string) => {
    if (key.startsWith('ezcv_user:') && key.includes('cover_letter')) throw new Error('QuotaExceededError');
    setItem(key, value);
  };
  settleGuestWork();
  assert.ok(guestKeys(browser).some((key) => key.includes('cover_letter_draft')));
  browser.local.setItem = setItem;
  settleGuestWork();
  assert.deepEqual(guestKeys(browser), []);
  assert.ok(storage.readScopedRaw(`${coverLetterDraft}:new:n1`));
});

/** The account's part has no room for keys with `part` in them. */
function fillUp(browser: ReturnType<typeof stubBrowser>, part: string): () => void {
  const setItem = browser.local.setItem.bind(browser.local);
  browser.local.setItem = (key: string, value: string) => {
    if (key.startsWith('ezcv_user:') && key.includes(part)) throw new Error('QuotaExceededError');
    setItem(key, value);
  };
  return () => void (browser.local.setItem = setItem);
}

test('a handover that fits in part makes one document of each, however often it is tried', async (t) => {
  const browser = stubBrowser(t);
  const server = stubServer(browser);
  // From before documents had a key of their own.
  const old = { docType: 'resume', templateId: 't', slug: '', ownerUsername: 'guest', createdAt: '', updatedAt: '' };
  const own = { ...old, id: 'cu', title: 'Cũ', content: cv('cũ') };
  storage.writeScopedJson(storage.WORKSPACE_KEYS.documents, [own]);
  storage.writeScopedJson(activeDraft, { id: 'nhap', title: 'Nháp', templateId: 't', content: cv('nháp'), unsent: true, serverUpdatedAt: null });
  storage.writeScopedJson(`${letterUnsent}:thu`, [{ id: 'u1' }]);
  noteGuestChoice(true);
  server.signIn(ANN);
  storage.writeScopedJson(activeDraft, { id: 'cua-ann', title: 'Ann', content: cv('Ann'), unsent: true });
  const makeRoom = fillUp(browser, 'unsent');
  for (let visit = 0; visit < 3; visit++) {
    settleGuestWork();
    await repo.fetchWorkspaceDocuments();
    assert.deepEqual(server.active('ann').map((doc) => doc.title).sort(), ['Cũ', 'Nháp']);
  }
  makeRoom();
  settleGuestWork();
  await repo.fetchWorkspaceDocuments();
  assert.equal(server.active('ann').length, 2);
  assert.deepEqual(guestKeys(browser), []);
});

test('two job descriptions, two questions and two chats of CVs without an id are both kept', async (t) => {
  for (const hasDraft of [true, false]) {
    const browser = stubBrowser(t);
    const server = stubServer(browser);
    const jd = storage.documentScopedKey(documentTargetJd, 'unsaved');
    const chats = storage.WORKSPACE_KEYS.aiChatHistory;
    const question = storage.documentScopedKey(storage.WORKSPACE_KEYS.chatQuestion, 'unsaved');
    storage.writeScopedRaw(jd, 'việc của khách');
    const letterJd = storage.documentScopedKey(storage.WORKSPACE_KEYS.letterJobPost, 'thư');
    storage.writeScopedRaw(letterJd, 'thư của khách');
    storage.writeScopedJson(question, { text: 'khách hỏi', files: ['a.txt'] });
    const typed = storage.documentScopedKey(storage.WORKSPACE_KEYS.chatQuestion, 'khác');
    storage.writeScopedJson(typed, { text: 'khách gõ', files: [], isTyped: true });
    storage.writeScopedJson(chats, { mau: [{ id: 'm1' }] });
    if (hasDraft) storage.writeScopedJson(activeDraft, { id: 'mau', title: 'Khách', templateId: 't', content: cv('khách'), unsent: true, serverUpdatedAt: null });
    noteGuestChoice(true);
    server.signIn(ANN);
    storage.writeScopedRaw(jd, 'việc của Ann');
    storage.writeScopedRaw(letterJd, 'thư của Ann');
    storage.writeScopedJson(question, { text: 'Ann hỏi', files: [] });
    storage.writeScopedJson(typed, { text: 'Ann gõ', files: [], isTyped: true });
    storage.writeScopedJson(chats, { mau: hasDraft ? [{ id: 'm2' }] : [{ id: 'm2' }, { id: 'm1' }] });
    storage.writeScopedJson(activeDraft, { id: 'mau', title: 'Ann', content: cv('Ann'), unsent: true, serverUpdatedAt: null });
    settleGuestWork();
    assert.equal(storage.readScopedRaw(letterJd), 'thư của Ann\n\nthư của khách');
    if (hasDraft) {
      // The guest's CV became a document, and its job description went with it.
      const [doc] = await repo.fetchWorkspaceDocuments();
      assert.deepEqual([doc.title, storage.readScopedRaw(`${documentTargetJd}:${doc.id}`)], ['Khách', 'việc của khách']);
      assert.equal(storage.readScopedRaw(jd), 'việc của Ann');
      assert.deepEqual(storage.readScopedJson(chats, {}), { mau: [{ id: 'm2' }], [doc.id]: [{ id: 'm1' }] });
    } else {
      assert.equal(storage.readScopedRaw(jd), 'việc của Ann\n\nviệc của khách');
      assert.deepEqual(storage.readScopedJson(question, {}), { text: 'Ann hỏi\n\nkhách hỏi', files: ['a.txt'] });
      assert.deepEqual(storage.readScopedJson(typed, {}), { text: 'Ann gõ\n\nkhách gõ', files: [], isTyped: true });
      assert.deepEqual(storage.readScopedJson(chats, {}), { mau: [{ id: 'm2' }, { id: 'm1' }] });
    }
    assert.equal(storage.readScopedJson<{ title?: string }>(activeDraft, {}).title, 'Ann');
    storage.clearAllWorkspaceClientData();
  }
});

test('lists of plain ids are joined', async (t) => {
  const browser = stubBrowser(t);
  const key = storage.WORKSPACE_KEYS.applicationsDeleting;
  storage.writeScopedJson(key, ['a1', 'a2']);
  noteGuestChoice(true);
  browser.signIn(ANN);
  storage.writeScopedJson(key, ['a2', 'a3']);
  settleGuestWork();
  assert.deepEqual(storage.readScopedJson<string[]>(key, []).sort(), ['a1', 'a2', 'a3']);
});

test('a choice the browser could not store is still followed', async (t) => {
  for (const kept of [true, false]) {
    const { browser, become } = await setUp(t);
    const setItem = browser.local.setItem.bind(browser.local);
    browser.local.setItem = (key: string, value: string) => {
      if (/choice|handover/.test(key)) throw new Error('QuotaExceededError');
      setItem(key, value);
    };
    noteGuestChoice(kept);
    become(ANN, kept);
    settleGuestWork();
    assert.deepEqual(guestKeys(browser), []);
    assert.equal((await repo.fetchWorkspaceDocuments()).length, kept ? 2 : 0);
    storage.clearAllWorkspaceClientData();
    // Followed once.
    browser.signIn(null);
    storage.writeScopedRaw(activeDraft, '{"id":"x"}');
    browser.signIn(ANN);
    settleGuestWork();
    assert.equal(guestKeys(browser).length, 1);
    storage.clearAllWorkspaceClientData();
  }
});

test('while somebody signs in, nothing is sent as the guest and no other guest takes over', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-25T08:00:00Z') });
  const { browser } = await setUp(t);
  const server = stubServer(browser);
  server.signIn(GUEST);
  const doc = await make('Đang mở');
  noteGuestChoice(true);
  // The server has done its part already, and this tab has not heard of it.
  server.before = (_method, path) => (path === '/api/auth/refresh' ? { status: 401 } : { status: 401, body: { code: 'SESSION_INVALID' } });
  browser.requests.length = 0;
  const saved = await repo.saveWorkspaceDocument(doc.id, { content: cv('gõ thêm') });
  assert.deepEqual([saved.source, saved.stored, browser.requests], ['local', true, []]);
  browser.signIn(null);
  assert.equal(await ensureSession(), false);
  assert.deepEqual(browser.requests, []);

  // Refused after all, or the tab that was signing in is gone.
  server.before = null;
  server.signIn(GUEST);
  t.mock.timers.tick(61_000);
  assert.equal((await repo.saveWorkspaceDocument(doc.id, { content: cv('gõ tiếp') })).source, 'server');
  noteGuestChoice(true);
  forgetGuestChoice();
  assert.equal((await repo.saveWorkspaceDocument(doc.id, { content: cv('gõ nữa') })).source, 'server');
});
