import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import { CvContentSchema, type CvDetail } from '../../../../contracts/cv.contract.ts';
import type { StoredDocumentRecord } from '../../../../lib/workspace/types.ts';
import { limitRoom, resolveSourceImports, stubBrowser, type StubBrowser } from '../../../../lib/workspace/__tests__/stub-browser.ts';

resolveSourceImports();
const { continueAsGuest } = await import('../../../../lib/auth/ended-session.ts');
const { createWorkOwner } = await import('../../../../lib/workspace/work-owner.ts');
const { noteGuestChoice, settleGuestWork } = await import('../../../../lib/workspace/guest-handover.ts');
const { findDocumentMove, recordDocumentMoves } = await import('../../../../lib/workspace/document-moves.ts');
const { createWriteLog, documentFingerprint } = await import('../document-sync.ts');
const { isOnlyOnPage, writeDraft } = await import('../draft-store.ts');
const { createSaveSession } = await import('../save-session.ts');
const { createCvSaver } = await import('../cv-saver.ts');
const { loadBuilderDocument } = await import('../load-document.ts');
const { getLocalDocuments, refreshLocalDocument } = await import('../../../../lib/workspace/local-documents.ts');
const { draftAsEdit } = await import('../../../../lib/workspace/local-edits.ts');
const { watchTabOnlyWork } = await import('../../../../lib/workspace/tab-only.ts');

const ANN = { id: 'ann', rememberMe: true };
const BOB = { id: 'bob', rememberMe: true };
const T0 = '2026-12-25T00:00:00.000Z';
const T1 = '2026-12-25T01:00:00.000Z';
const cvOf = (name: string, over: Partial<CvDetail> = {}) =>
  ({ id: 'doc-1', docType: 'resume', title: 'CV', templateId: 't', content: { personalInfo: { fullName: name } }, updatedAt: T0, ...over }) as unknown as CvDetail;
const nameOf = (raw: string | null) =>
  raw === null ? null : (JSON.parse(raw) as CvDetail).content.personalInfo.fullName;
const all = (storage: Storage) => keys(storage).map((key) => storage.getItem(key)).join();
const keys = (storage: Storage) => Array.from({ length: storage.length }, (_, index) => storage.key(index)!);

beforeEach(() => continueAsGuest());

/** The saver of a builder that has `documentId` open. */
function builder(documentId: string | undefined) {
  const cv = cvOf('cũ');
  const session = createSaveSession({
    cv, dirty: false, atsScore: 0, atsScoredCv: cv, documentId, owner: createWorkOwner(),
  });
  Object.assign(session, { hydrated: true, serverUpdatedAt: documentId ? T0 : null });
  const writeLog = createWriteLog();
  const writeMirror = (next: CvDetail) => writeDraft(session, writeLog, next);
  const asked: string[] = [];
  const trash: boolean[] = [];
  const saver = createCvSaver({
    session,
    writeLog,
    writeMirror,
    scheduleMirror: () => {},
    noteServerVersion: (updatedAt) => (session.serverUpdatedAt = updatedAt),
    followDocumentMove: () => {
      const move = session.documentId ? findDocumentMove(session.documentId) : null;
      if (move) Object.assign(session, { documentId: move.to, serverUpdatedAt: move.updatedAt });
    },
    adoptDocumentId: (id) => (session.documentId = id),
    markUnsaved: () => {},
    askAboutVersion: (latest) => asked.push(latest.id),
    noteTrash: (isTrashed) => trash.push(isTrashed),
  });
  const edit = (name: string, keepalive = false) => {
    session.cv = cvOf(name);
    session.dirty = true;
    return saver.send(session.cv, { keepalive });
  };
  return { session, writeLog, writeMirror, saver, edit, asked, trash };
}

/** The server ends the session: the refused refresh takes the cookies with it. */
const endSession = (browser: StubBrowser) => {
  browser.respond = (_method, path) => {
    if (path === '/api/auth/refresh') browser.signIn(null);
    return { status: 401, body: { code: path === '/api/auth/refresh' ? 'REFRESH_EXPIRED' : 'UNAUTHORIZED' } };
  };
};

test('after a 401 a signed-in CV is sent nowhere, and its author finds the text', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  const { edit, saver } = builder('doc-1');
  endSession(browser);

  const first = await edit('một');
  assert.deepEqual([first.status, first.errorKind, first.autoRetry], ['error', 'session', false]);
  const after401 = browser.requests.length;

  assert.equal((await edit('hai')).errorKind, 'session');
  // Something else on the page or in another tab started a guest session.
  browser.signIn({ id: 'guest-9', isAnonymous: true });
  assert.equal((await edit('ba')).errorKind, 'session');
  assert.equal((await edit('bốn', true)).errorKind, 'session');
  await assert.rejects(saver.ensurePersisted());
  browser.signIn(BOB);
  assert.equal((await edit('năm')).errorKind, 'session');

  assert.deepEqual(browser.requests.slice(after401), []);
  assert.deepEqual(keys(browser.local).filter((key) => !key.startsWith('ezcv_user:ann:')), []);

  // The same person again, without "remember me" this time.
  browser.signIn({ ...ANN, rememberMe: false });
  browser.respond = () => ({ status: 200, body: { ...cvOf('cũ'), updatedAt: T0 } });
  const loaded = await loadBuilderDocument({ docId: 'doc-1' });
  assert.equal(loaded.cv?.content.personalInfo.fullName, 'năm');
  assert.equal(loaded.unsaved, true);
  browser.respond = (_method, _path, body) => ({ status: 200, body: { id: 'doc-1', docType: 'resume', ...body, updatedAt: T1 } });
  assert.equal((await edit('sáu')).status, 'saved');
});

test('typed after a reload with the session over, the text waits for its author', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  await builder('doc-1').edit('gõ trước', true);
  browser.signIn(null);
  // The page is loaded again: nothing of it is in memory.
  const loaded = await loadBuilderDocument({ docId: 'doc-1' });
  assert.equal(loaded.cv?.content.personalInfo.fullName, 'gõ trước');
  assert.equal(loaded.missing, false);
  const { edit } = builder('doc-1');
  const outcome = await edit('gõ sau');
  assert.deepEqual([outcome.status, outcome.errorKind], ['error', 'session']);
  assert.equal(nameOf(browser.local.getItem('ezcv_user:ann:active_draft_v1')), 'gõ sau');
  assert.deepEqual(keys(browser.local).filter((key) => key.startsWith('ezcv_guest')), []);
});

test('an unsent edit survives when another CV is edited before it could be sent', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  const first = builder('doc-1');
  const second = builder('doc-2');
  browser.signIn(null);
  await first.edit('sửa CV một');
  await second.edit('sửa CV hai');
  await second.edit('sửa CV hai, thêm');
  browser.signIn(ANN);
  browser.respond = (_method, path) => ({ status: 200, body: { ...cvOf('cũ'), id: path.split('/').at(-1) } });
  for (const [docId, text] of [['doc-1', 'sửa CV một'], ['doc-2', 'sửa CV hai, thêm']]) {
    const loaded = await loadBuilderDocument({ docId });
    assert.deepEqual([loaded.cv?.content.personalInfo.fullName, loaded.unsaved, loaded.baseUpdatedAt], [text, true, T0]);
  }
});

const LONG = 'dài '.repeat(1000);
const DRAFT = 'ezcv_user:ann:active_draft_v1';

/** Ann's CV one has an unsent edit, and CV two is edited while they are signed out. */
async function twoUnsent(t: Parameters<typeof stubBrowser>[0], rememberMe = true) {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  const first = builder('doc-1');
  browser.signIn(null);
  await first.edit(LONG);
  browser.signIn({ ...ANN, rememberMe });
  const second = builder('doc-2');
  const reopenFirst = async () => {
    browser.respond = (_method, path) => ({ status: 200, body: { ...cvOf('cũ'), id: path.split('/').at(-1) } });
    const loaded = await loadBuilderDocument({ docId: 'doc-1' });
    return [loaded.cv?.content.personalInfo.fullName, loaded.unsaved];
  };
  return { browser, second, reopenFirst };
}

test('the other CV’s unsent edit is never lost to a nearly full browser', async (t) => {
  for (const [free, isKept] of [[1e6, true], [3000, true], [100, false]] as const) {
    const { browser, second, reopenFirst } = await twoUnsent(t);
    const makeRoom = limitRoom(browser.local, free);
    assert.equal(second.writeMirror(cvOf('sửa CV hai')), isKept, `${free} characters free`);
    makeRoom();
    assert.deepEqual(await reopenFirst(), [LONG, true], `${free} characters free`);
  }
});

test('with room for both, the only copy of an edit is not taken away before it is stored again', async (t) => {
  const { browser, second } = await twoUnsent(t);
  const setItem = browser.local.setItem;
  browser.local.setItem = (key, value) => {
    if (key.endsWith('documents_v1')) assert.ok(browser.local.getItem(DRAFT)?.includes(LONG));
    setItem.call(browser.local, key, value);
  };
  assert.equal(second.writeMirror(cvOf('sửa CV hai')), true);
});

test('a draft goes back to the storage it came from', async (t) => {
  const { browser, second, reopenFirst } = await twoUnsent(t, false);
  limitRoom(browser.session, 200);
  assert.equal(second.writeMirror(cvOf('sửa CV hai')), false);
  assert.ok(browser.local.getItem(DRAFT)?.includes(LONG));
  assert.deepEqual(await reopenFirst(), [LONG, true]);
});

test('a tab with a draft of its own does not lose the newer one of the other tab', async (t) => {
  const { browser, second, reopenFirst } = await twoUnsent(t, false);
  // Left in this tab by the same person, from before they signed in elsewhere.
  const own = { ...cvOf('sửa CV hai'), id: 'doc-2', unsent: true, serverUpdatedAt: T0, draftSavedAt: T0 };
  browser.session.setItem(DRAFT, JSON.stringify(own));
  assert.equal(second.writeMirror(cvOf('sửa CV hai, thêm')), true);
  assert.deepEqual(await reopenFirst(), [LONG, true]);
});

/** The first CV's text is only on the page: another tab took the room as soon as it was free. */
async function heldFirst(t: Parameters<typeof stubBrowser>[0], before?: (browser: StubBrowser) => void) {
  const all = await twoUnsent(t);
  before?.(all.browser);
  const { local } = all.browser;
  limitRoom(local, 1000);
  const removeItem = local.removeItem;
  local.removeItem = (key) => {
    removeItem.call(local, key);
    if (key === DRAFT) local.setItem('tab khác', 'x'.repeat(4500));
  };
  assert.equal(all.second.writeMirror(cvOf('sửa CV hai')), false);
  assert.equal(local.getItem(DRAFT), null);
  local.removeItem = removeItem;
  const save = (one: ReturnType<typeof builder>, name: string) => {
    all.browser.respond = (_method, path, body) => ({ status: 200, body: { id: path.split('/').at(-1), docType: 'resume', ...body, updatedAt: T1 } });
    return one.edit(name);
  };
  const isAsked = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  return { ...all, save, isAsked, makeRoom: () => local.removeItem('tab khác') };
}

test('with no way back either, the page keeps the edit and says so until there is room', async (t) => {
  const { browser, second, reopenFirst, save, isAsked, makeRoom } = await heldFirst(t);
  assert.equal((await save(second, 'sửa CV hai')).status, 'error', 'also when the server has CV two');
  assert.equal(isAsked(), true, 'on any page: the builder may have been left');
  assert.deepEqual(await reopenFirst(), [LONG, true]);

  makeRoom();
  assert.equal((await save(second, 'sửa CV hai, thêm')).status, 'saved');
  assert.ok(all(browser.local).includes(LONG));
  assert.equal(isAsked(), false);
  assert.deepEqual(await reopenFirst(), [LONG, true]);
});

test('closing the page is one more try to find a place', async (t) => {
  const { browser, isAsked, makeRoom } = await heldFirst(t);
  makeRoom();
  assert.equal(isAsked(), false);
  assert.ok(all(browser.local).includes(LONG));
});

test('a text that found no place does not come back over a newer one', async (t) => {
  const { browser, reopenFirst, save, isAsked, makeRoom } = await heldFirst(t);
  const first = builder('doc-1');
  assert.equal((await save(first, 'mới hơn')).status, 'saved');
  assert.equal(isAsked(), false);
  makeRoom();
  assert.equal(isAsked(), false);
  assert.ok(!all(browser.local).includes(LONG));
  assert.notEqual((await reopenFirst())[0], LONG);
});

test('an earlier save that is answered late does not drop the newer text', async (t) => {
  let answer = () => {};
  const isAnswered = new Promise<void>((resolve) => (answer = resolve));
  let saving: Promise<unknown> = Promise.resolve();
  const { isAsked } = await heldFirst(t, (browser) => {
    const send = globalThis.fetch;
    globalThis.fetch = (...args) => isAnswered.then(() => send(...args));
    browser.respond = (_method, _path, body) => ({ status: 200, body: { id: 'doc-1', docType: 'resume', ...body, updatedAt: T1 } });
    t.mock.timers.enable({ apis: ['Date'], now: Date.now() - 60_000 });
    saving = builder('doc-1').edit('cũ hơn');
    t.mock.timers.reset();
  });
  answer();
  await saving;
  assert.equal(isAsked(), true);
});

test('closing the page warns while the text is nowhere else', (t) => {
  const browser = stubBrowser(t);
  const { session, writeLog } = builder(undefined);
  const isLost = () => isOnlyOnPage(session, writeLog);
  assert.equal(isLost(), false);
  Object.assign(session, { cv: cvOf('gõ'), dirty: true });
  assert.equal(isLost(), false, 'kept as a draft');
  const makeRoom = limitRoom(browser.local, -200);
  session.cv = cvOf('gõ thêm nữa');
  assert.equal(isLost(), true, 'no room');
  makeRoom();
  assert.equal(isLost(), false);
  noteGuestChoice(false);
  browser.signIn(BOB);
  settleGuestWork();
  assert.equal(isLost(), true, 'deleted in another tab');
  session.clearedCv = session.cv;
  assert.equal(isLost(), false, 'cleared here');
});

test('offline, an edit that only fitted into the record of its CV is no reason to warn', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  const { session, writeLog, edit } = builder('doc-1');
  const setItem = browser.local.setItem;
  browser.local.setItem = (key, value) => {
    if (key === DRAFT) throw new Error('QuotaExceededError');
    setItem.call(browser.local, key, value);
  };
  assert.equal((await edit('chỉ trong bản ghi')).status, 'local');
  assert.equal(isOnlyOnPage(session, writeLog), false);
  session.cv = cvOf('gõ thêm');
  assert.equal(isOnlyOnPage(session, writeLog), true);
});

test('a save without an answer is still known as our own after another CV took the draft', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  const first = builder('doc-1');
  const second = builder('doc-2');
  await first.edit('đã tới máy chủ');
  browser.signIn(null);
  await first.edit('gõ tiếp');
  await second.edit('CV hai');
  browser.signIn(ANN);
  browser.respond = () => ({ status: 200, body: { ...cvOf('đã tới máy chủ'), updatedAt: T1 } });
  const loaded = await loadBuilderDocument({ docId: 'doc-1' });
  assert.deepEqual([loaded.cv?.content.personalInfo.fullName, loaded.baseUpdatedAt], ['gõ tiếp', T1]);
  assert.ok(loaded.pendingWrites?.length);
});

test('a CV that is not a document yet is not created for somebody else', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  const { edit, saver } = builder(undefined);
  browser.signIn(null);
  assert.equal((await edit('một')).errorKind, 'session');
  await assert.rejects(saver.ensurePersisted());
  assert.deepEqual(browser.requests, []);
  assert.equal(nameOf(browser.local.getItem('ezcv_user:ann:active_draft_v1')), 'một');
});

test('what the server answers to another account is a session problem, not a conflict or a lost CV', async (t) => {
  for (const status of [404, 409, 500]) {
    const browser = stubBrowser(t);
    browser.signIn(ANN);
    const { edit, asked } = builder('doc-1');
    browser.respond = (method) => {
      browser.signIn(BOB);
      return method === 'GET' ? { status: 200, body: cvOf('của Bob') } : { status, body: {} };
    };
    const outcome = await edit('một');
    assert.deepEqual([outcome.errorKind, outcome.conflict], ['session', false], String(status));
    assert.deepEqual(asked, []);
    assert.equal(nameOf(browser.local.getItem('ezcv_user:ann:active_draft_v1')), 'một');
    assert.deepEqual(keys(browser.local).filter((key) => key.startsWith('ezcv_user:bob')), []);
  }
});

test('a guest goes on as another guest', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn({ id: 'guest-0', isAnonymous: true });
  browser.local.setItem('ezcv_local_migrated_v1', 'guest-0');
  const { edit } = builder('doc-1');
  browser.signIn(null);
  browser.respond = (_method, path, body) => {
    if (path !== '/api/auth/guest') return { status: 200, body: { id: 'doc-1', docType: 'resume', ...body, updatedAt: T1 } };
    browser.signIn({ id: 'guest-1', isAnonymous: true });
    return { status: 201, body: { user: { id: 'guest-1' } } };
  };
  assert.equal((await edit('một')).status, 'saved');
});

test('a guest\'s open CV after somebody signed in in another tab', async (t) => {
  for (const kept of [true, false]) {
    const browser = stubBrowser(t);
    browser.signIn({ id: 'guest-0', isAnonymous: true });
    const { edit } = builder('doc-1');
    noteGuestChoice(kept);
    browser.signIn(ANN);
    settleGuestWork();
    browser.respond = (_method, _path, body) => ({ status: 200, body: { id: 'doc-1', docType: 'resume', ...body, updatedAt: T1 } });
    const outcome = await edit('gõ sau');
    // Signing in would not bring back what was not kept.
    assert.deepEqual([outcome.status, outcome.errorKind], kept ? ['saved', null] : ['error', 'other']);
    assert.equal(outcome.autoRetry, false);
    assert.equal(browser.requests.length, kept ? 1 : 0);
  }
});

/** Two builders of one CV over a server with versions, as the hook opens them. */
async function openInTabs(t: Parameters<typeof stubBrowser>[0], storedScore: number | null) {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  let doc: Record<string, unknown> = { ...cvOf('cũ'), atsScore: storedScore };
  const patches: Record<string, unknown>[] = [];
  let minute = 0;
  const change = (part: Record<string, unknown>) => {
    doc = { ...doc, ...part, updatedAt: `2026-12-25T02:${String(++minute).padStart(2, '0')}:00.000Z` };
  };
  browser.respond = (method, _path, { expectedUpdatedAt, ...body }) => {
    if (method === 'GET') return { status: 200, body: doc };
    if (expectedUpdatedAt && expectedUpdatedAt !== doc.updatedAt) return { status: 409, body: {} };
    patches.push(body);
    change(body);
    return { status: 200, body: doc };
  };
  const openTab = async (score = 72, initialDocument?: StoredDocumentRecord) => {
    const loaded = await loadBuilderDocument({ docId: 'doc-1', initialDocument });
    const tab = builder('doc-1');
    tab.writeLog.restore(loaded.pendingWrites ?? []);
    if (loaded.baseFingerprint) tab.writeLog.opened(loaded.baseFingerprint);
    Object.assign(tab.session, {
      cv: loaded.cv, atsScoredCv: loaded.cv, atsScore: score, serverUpdatedAt: loaded.baseUpdatedAt, dirty: loaded.unsaved,
    });
    return { ...tab, loaded, saveScore: () => tab.saver.saveScore(loaded.storedScore!) };
  };
  return { browser, patches, openTab, change, stored: () => doc };
}

test('opening a CV stores its score alone, once, and leaves the draft as it is', async (t) => {
  const { browser, patches, openTab, stored } = await openInTabs(t, null);
  const tab = await openTab();
  await tab.saveScore();
  assert.deepEqual(patches, [{ atsScore: 72 }]);
  assert.equal(browser.local.getItem('ezcv_user:ann:active_draft_v1'), null);
  assert.equal(tab.session.serverUpdatedAt, stored().updatedAt);
  await (await openTab()).saveScore();
  assert.equal(patches.length, 1, 'the stored one is right');
  assert.equal((await tab.edit('mới')).status, 'saved');
});

test('no score is stored for unsaved edits, or when the server does not answer', async (t) => {
  const { browser, patches, openTab } = await openInTabs(t, null);
  const tab = await openTab();
  tab.session.dirty = true;
  await tab.saveScore();
  assert.deepEqual(patches, []);
  tab.session.dirty = false;
  browser.respond = () => ({ status: 404, body: {} });
  await tab.saveScore();
  assert.equal(JSON.parse(browser.local.getItem('ezcv_user:ann:documents_v1')!)[0].localEdit, undefined);
});

test('another tab that stored the score is no conflict; one that changed the CV is', async (t) => {
  const { openTab, stored, change } = await openInTabs(t, null);
  const [first, second] = [await openTab(), await openTab()];
  await first.saveScore();
  const outcome = await second.edit('sửa');
  assert.deepEqual([outcome.conflict, outcome.resend], [false, true]);
  assert.equal((await second.edit('sửa')).status, 'saved');
  assert.deepEqual(second.asked, []);

  // The page was left with an edit while another tab stored the score.
  const third = await openTab();
  third.session.cv = cvOf('gõ dở');
  writeDraft(third.session, third.writeLog, third.session.cv);
  change({ atsScore: 80 });
  const again = await openTab();
  assert.equal(again.loaded.unsaved, true);
  assert.equal(again.loaded.baseUpdatedAt, stored().updatedAt);

  change({ content: { personalInfo: { fullName: 'người khác' } } });
  assert.equal((await again.edit('đè lên')).conflict, true);
  assert.deepEqual(again.asked, ['doc-1']);
  // Opened again, the draft is still based on the version before that change.
  writeDraft(again.session, again.writeLog, again.session.cv);
  const last = await openTab();
  assert.equal((await last.edit('đè lên')).conflict, true);
});

test('another tab gave the CV its new id and saved: this one asks which version stays', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  const { edit, asked, session } = builder('id-1');
  recordDocumentMoves([{ id: 'id-1', to: 'id-2', updatedAt: T0 }]);
  browser.respond = (method, path) => {
    if (!path.endsWith('/id-2')) return { status: 404, body: {} };
    if (method === 'PATCH') return { status: 409, body: { code: 'CONFLICT_STALE_DOCUMENT' } };
    return { status: 200, body: { ...cvOf('thẻ kia'), id: 'id-2', updatedAt: T1 } };
  };
  assert.equal((await edit('thẻ này')).conflict, true);
  assert.deepEqual([asked, session.documentId], [['id-2'], 'id-2']);
});

test('a copy of what the server has does not push out the chats', (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  const { writeLog, writeMirror } = builder('doc-1');
  const chats = 'ezcv_user:ann:ai_chat_history_v1';
  browser.local.setItem(chats, JSON.stringify({ other: [{ id: 'm', role: 'user', text: LONG }] }));
  limitRoom(browser.local, 100);
  const saved = cvOf('đã gửi '.repeat(100));
  writeLog.opened(documentFingerprint(saved));
  assert.equal(writeMirror(saved), false);
  assert.ok(browser.local.getItem(chats));
  assert.equal(writeMirror(cvOf('chưa gửi '.repeat(100))), true);
  assert.equal(browser.local.getItem(chats), null);
});

test('the CV the page opened is the same one as the record of the server', async (t) => {
  const { openTab, stored, change } = await openInTabs(t, null);
  // As the backend has it: without the lists nobody filled in.
  change({
    content: {
      personalInfo: { fullName: 'cũ', title: '', email: 'a@b.co', location: '' },
      experience: [], education: [], skills: [], projects: [],
    },
  });
  const record = stored() as unknown as CvDetail;
  // The page gives it to the builder as the contract reads it.
  const second = await openTab(72, { ...record, content: CvContentSchema.parse(record.content) } as StoredDocumentRecord);
  await (await openTab()).saveScore();
  const outcome = await second.edit('sửa');
  assert.deepEqual([outcome.conflict, outcome.resend, second.asked], [false, true, []]);
});

const contentOf = (name: string) => ({ content: { personalInfo: { fullName: name } } });

/** A tab whose CV an agent has just changed, as the page takes that over. */
async function afterAgent(t: Parameters<typeof stubBrowser>[0]) {
  const all = await openInTabs(t, 72);
  const tab = await all.openTab();
  all.change(contentOf('của trợ lý'));
  tab.session.cv = tab.saver.takeServerVersion(all.stored() as never);
  return { ...all, tab };
}

test('undoing what an agent changed is an edit, also when the page closes before it is saved', async (t) => {
  const { browser, tab, openTab } = await afterAgent(t);
  browser.signIn(null);
  await tab.edit('cũ', true);
  browser.signIn(ANN);
  const again = await openTab();
  assert.deepEqual([again.loaded.cv?.content.personalInfo.fullName, again.loaded.unsaved], ['cũ', true]);
  assert.equal((await again.edit('cũ')).status, 'saved');
});

test('after an agent changed the CV, the version before that is somebody else’s change', async (t) => {
  const { tab, change } = await afterAgent(t);
  change(contentOf('cũ'));
  assert.equal((await tab.edit('mới')).conflict, true);
  assert.deepEqual(tab.asked, ['doc-1']);
});

test('another tab’s score is no conflict after an agent update or creating the CV here', async (t) => {
  const scored = async ({ tab, change }: Pick<Awaited<ReturnType<typeof afterAgent>>, 'tab' | 'change'>) => {
    change({ atsScore: 90 });
    const outcome = await tab.edit('sửa');
    assert.deepEqual([outcome.conflict, outcome.resend, tab.asked], [false, true, []]);
  };
  await scored(await afterAgent(t));

  const made = await openInTabs(t, 72);
  const newTab = builder(undefined);
  const respond = made.browser.respond;
  made.browser.respond = (method, path, body) => {
    if (method === 'POST') made.change(body);
    return method === 'POST' ? { status: 201, body: made.stored() } : respond(method, path, body);
  };
  newTab.session.cv = cvOf('mới tạo');
  await newTab.saver.ensurePersisted();
  newTab.session.serverUpdatedAt = made.stored().updatedAt as string;
  await scored({ tab: newTab as never, change: made.change });
});

test('a stored score is left alone, and one that went with an edit is not sent again', async (t) => {
  const old = await openInTabs(t, 60);
  await (await old.openTab(72)).saveScore();
  assert.deepEqual(old.patches, []);

  const { openTab, patches } = await openInTabs(t, null);
  const tab = await openTab();
  // A recovered draft: it is saved with its score, and only then is the CV settled.
  tab.session.cv = tab.session.atsScoredCv = cvOf('nháp');
  tab.session.dirty = true;
  assert.equal((await tab.saver.send(tab.session.cv, { keepalive: false })).status, 'saved');
  tab.session.dirty = false;
  await tab.saveScore();
  assert.deepEqual(patches.map((patch) => patch.atsScore), [72]);
});

test('a CV that has no design again, after undo or an old version, is sent without the last one', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  const design = { paperSize: 'a4', fontSize: 9, lineHeight: 0.62, marginMm: 12 } as const;
  let stored: Record<string, unknown> = { ...cvOf('cũ', { designConfig: { ...design } }) };
  // Like the server, which leaves alone what a change does not name. The body went through JSON.
  browser.respond = (_method, _path, body) => ({ status: 200, body: (stored = { ...stored, ...body, updatedAt: T1 }) });
  const { session, saver, writeLog } = builder('doc-1');
  session.cv = cvOf('cũ', { designConfig: undefined });
  assert.equal((await saver.send(session.cv, { keepalive: false })).status, 'saved');
  assert.deepEqual(stored.designConfig, {});
  // What came back is what was sent, not somebody else's change.
  assert.equal(writeLog.isConfirmed(documentFingerprint(stored as unknown as CvDetail)), true);

  // Offline, this browser's own copy loses it too.
  stored = { ...stored, designConfig: design };
  refreshLocalDocument(stored as never);
  browser.respond = () => ({ status: 503 });
  await saver.send(session.cv, { keepalive: true });
  assert.deepEqual(getLocalDocuments().find((doc) => doc.id === 'doc-1')?.designConfig, {});
});

test('another CV’s draft without a design does not get the old one back in its record', () => {
  const record = cvOf('cũ', { designConfig: { paperSize: 'a4', fontSize: 9, lineHeight: 0.62, marginMm: 12 } });
  assert.deepEqual(draftAsEdit('doc-1', record as never, cvOf('mới') as never).designConfig, {});
});

test('a save says when the CV has gone to the trash meanwhile, and when it is back', async (t) => {
  const { openTab, change } = await openInTabs(t, 72);
  const tab = await openTab();
  assert.equal((await tab.edit('một')).status, 'saved');
  assert.deepEqual(tab.trash, [false]);
  change({ deletedAt: T1 });
  // The first answer is a 409: moving it to the trash made a new version.
  assert.equal((await tab.edit('hai')).resend, true);
  assert.equal(tab.trash.at(-1), true);
  assert.equal((await tab.edit('hai')).status, 'saved');
  assert.equal(tab.trash.at(-1), true);
  change({ deletedAt: null });
  assert.equal((await tab.edit('ba')).resend, true);
  assert.equal(tab.trash.at(-1), false);
});

test('without "remember me", closing the tab asks once a save has not gone through', async (t) => {
  for (const [rememberMe, status, isLost] of [[false, 503, true], [false, 409, true], [false, 400, true], [true, 503, false]] as const) {
    const browser = stubBrowser(t);
    browser.signIn({ id: 'ann', rememberMe });
    const { session, writeLog, edit } = builder('doc-1');
    Object.assign(session, { cv: cvOf('đang gõ'), dirty: true });
    assert.equal(isOnlyOnPage(session, writeLog), false, 'the moment before a save');
    browser.respond = (method) =>
      method === 'PATCH' ? { status, body: { code: 'NO' } } : { status: 200, body: { ...cvOf('ở nơi khác'), updatedAt: T1 } };
    await edit('chưa gửi được');
    assert.equal(isOnlyOnPage(session, writeLog), isLost, `${status}`);
    session.cv = cvOf('gõ tiếp');
    assert.equal(isOnlyOnPage(session, writeLog), isLost, 'still');
    browser.respond = (_method, path, body) => ({ status: 200, body: { id: path.split('/').at(-1), docType: 'resume', ...body, updatedAt: T1 } });
    assert.equal((await edit('gửi được')).status, 'saved');
    session.cv = cvOf('gõ nữa');
    assert.equal(isOnlyOnPage(session, writeLog), false, 'the server had the last one');
  }
});

test('a tab that is shown again takes the newer version, unless it has something unsent', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  const { session, saver, edit } = builder('doc-1');
  let server = { ...cvOf('cũ'), updatedAt: T0 };
  browser.respond = (method) => (method === 'GET' ? { status: 200, body: server } : { status: 503, body: {} });
  const names = async () => (await saver.newerVersion())?.content.personalInfo.fullName ?? null;
  assert.equal(await names(), null, 'the same version');
  server = { ...cvOf('cũ'), updatedAt: '2026-12-25T00:30:00.000Z' };
  assert.equal(await names(), null, 'the same text: only its score was stored');
  assert.equal(session.serverUpdatedAt, server.updatedAt, 'but edits start from it');
  server = { ...cvOf('thẻ khác'), updatedAt: T1 };
  assert.equal(await names(), 'thẻ khác');
  assert.equal(session.serverUpdatedAt, T1);

  server = { ...cvOf('mới nữa'), updatedAt: '2026-12-25T02:00:00.000Z' };
  await edit('chưa gửi được');
  assert.equal(await names(), null);
  assert.equal(session.serverUpdatedAt, T1, 'so the save is refused and the person is asked');
  session.dirty = false;
  const answer = saver.newerVersion();
  session.dirty = true;
  assert.equal(await answer, null, 'typed while the answer was on its way');
});

test('without "remember me", a save that hangs counts as one that did not arrive', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn({ id: 'ann', rememberMe: false });
  const { session, writeLog, edit } = builder('doc-1');
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const send = globalThis.fetch;
  let answer = () => {};
  const isAnswered = new Promise<void>((resolve) => (answer = resolve));
  globalThis.fetch = (...args) => isAnswered.then(() => send(...args));
  browser.respond = (_method, _path, body) => ({ status: 200, body: { id: 'doc-1', docType: 'resume', ...body, updatedAt: T1 } });
  const saving = edit('treo');
  t.mock.timers.setTime(Date.now() + 1000);
  assert.equal(isOnlyOnPage(session, writeLog), false);
  t.mock.timers.setTime(Date.now() + 1500);
  assert.equal(isOnlyOnPage(session, writeLog), true);
  answer();
  assert.equal((await saving).status, 'saved');
  assert.equal(isOnlyOnPage(session, writeLog), false);
});

test('without "remember me", closing asks also after the editor was left', async (t) => {
  const browser = stubBrowser(t);
  watchTabOnlyWork();
  const isAsked = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  browser.signIn({ id: 'ann', rememberMe: false });
  const { edit, session, writeMirror } = builder('doc-1');
  Object.assign(session, { cv: cvOf('đang gõ'), dirty: true });
  writeMirror(session.cv);
  assert.equal(isAsked(), false, 'the moment before a save');
  browser.signIn(null);
  assert.equal((await edit('sau khi hết phiên')).errorKind, 'session');
  assert.equal(isAsked(), true);

  // The save had arrived, and only its answer was lost.
  browser.signIn({ id: 'ann', rememberMe: false });
  browser.respond = () => ({ status: 200, body: { ...cvOf('sau khi hết phiên'), updatedAt: T1 } });
  await loadBuilderDocument({ docId: 'doc-1' });
  assert.equal(isAsked(), false);
});
