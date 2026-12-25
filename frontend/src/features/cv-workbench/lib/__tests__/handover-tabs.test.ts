/** An editor left open in a second tab while the first one signs in. Nothing is broadcast here. */

import assert from 'node:assert/strict';
import test, { beforeEach, type TestContext } from 'node:test';

import type { CvDetail } from '@/contracts/cv.contract';
import {
  memoryStorage,
  resolveSourceImports,
  skipRetryPauses,
  stubBrowser,
} from '../../../../lib/workspace/__tests__/stub-browser.ts';
import { offline, stubServer } from '../../../../lib/workspace/__tests__/stub-server.ts';

resolveSourceImports();
const { forgetGuestChoice, noteGuestChoice, settleGuestWork } = await import('../../../../lib/workspace/guest-handover.ts');
const { createWorkspaceDocument } = await import('../../../../lib/workspace/create-document.ts');
const { saveWorkspaceDocument, fetchWorkspaceDocuments } = await import('../../../../lib/workspace/documents-repo.ts');
const { createWorkOwner } = await import('../../../../lib/workspace/work-owner.ts');
const storage = await import('../../../../lib/workspace/storage.ts');
const { continueAsGuest } = await import('../../../../lib/auth/ended-session.ts');
const { createSaveSession } = await import('../save-session.ts');
const { createWriteLog } = await import('../document-sync.ts');
const { writeDraft } = await import('../draft-store.ts');
const { addVersionSnapshot } = await import('../version-store.ts');
const { saveTargetJd } = await import('../target-jd-store.ts');
const { saveChat } = await import('../chat-history-store.ts');

const GUEST = { id: 'guest-0', isAnonymous: true };
const ANN = { id: 'ann', rememberMe: true };
const cv = (name: string) => ({ personalInfo: { fullName: name } }) as never;

beforeEach(() => {
  continueAsGuest();
  storage.clearAllWorkspaceClientData();
});

const keysOf = (browser: ReturnType<typeof stubBrowser>) =>
  [browser.local, browser.session].flatMap((area) => Array.from({ length: area.length }, (_, index) => area.key(index)!));

/** A guest's CV, open in another tab when `user` signs in. */
async function setUp(t: TestContext, { isOffline = false } = {}) {
  skipRetryPauses(t);
  const browser = stubBrowser(t);
  const server = stubServer(browser);
  server.signIn(GUEST);
  if (isOffline) server.before = offline;
  const doc = await createWorkspaceDocument({ docType: 'resume', title: 'CV', content: cv('khách') });
  const owner = createWorkOwner();
  const opened = { id: doc.id, title: 'CV', templateId: 't', content: cv('khách'), updatedAt: doc.updatedAt } as unknown as CvDetail;
  const session = createSaveSession({ cv: opened, dirty: true, atsScore: 0, atsScoredCv: opened, documentId: doc.id, owner });
  Object.assign(session, { hydrated: true, serverUpdatedAt: doc.updatedAt });
  /** Everything an open editor writes by itself. */
  const typeOn = () => [
    writeDraft(session, createWriteLog(), { ...opened, content: cv('gõ sau') } as CvDetail),
    addVersionSnapshot(doc.id, { id: 'v', label: '', templateId: 't', createdAt: '2026-12-25T00:00:00.000Z', content: cv('gõ sau') } as never, owner.scope()),
    saveTargetJd(doc.id, 'mô tả', owner.scope()),
  ];
  const signInElsewhere = (user: { id: string; rememberMe?: boolean }, kept: boolean | null) => {
    noteGuestChoice(kept);
    server.before = null;
    if (kept) server.merge(GUEST.id, user.id);
    else for (const [id, item] of server.docs) if (item.userId === GUEST.id) server.docs.delete(id);
    server.signIn(user);
    settleGuestWork();
  };
  return { browser, server, doc, owner, typeOn, signInElsewhere };
}

test('kept: the open editor goes on in the account', async (t) => {
  const { browser, server, doc, owner, typeOn, signInElsewhere } = await setUp(t);
  signInElsewhere(ANN, true);
  assert.deepEqual([owner.access(), owner.isGuest, owner.handover()], ['open', false, 'kept']);
  assert.deepEqual(typeOn(), [true, true, true]);
  saveChat(doc.id, [{ id: 'm' } as never], owner.scope());
  assert.deepEqual(keysOf(browser).filter((key) => key.startsWith('ezcv_guest:')), []);
  const result = await saveWorkspaceDocument(doc.id, { content: cv('gõ sau') });
  assert.deepEqual([result.source, server.docs.get(doc.id)?.userId], ['server', 'ann']);

  // From then on it is hers, also when her session ends and somebody else comes.
  browser.signIn(null);
  assert.equal(owner.access(), 'signed-out');
  browser.signIn({ id: 'bob' });
  assert.equal(owner.access(), 'other-account');
  assert.equal(owner.scope().prefix, 'ezcv_user:ann:');
});

test('not kept: nothing of the open editor comes back to this device', async (t) => {
  const { browser, doc, owner, typeOn, signInElsewhere } = await setUp(t);
  signInElsewhere(ANN, false);
  const before = keysOf(browser);
  const check = async () => {
    assert.deepEqual([owner.access(), owner.handover()], ['discarded', 'discarded']);
    assert.deepEqual(typeOn(), [false, false, false]);
    saveChat(doc.id, [{ id: 'm' } as never], owner.scope());
    assert.deepEqual(keysOf(browser).sort(), before.sort());
  };
  await check();
  // Neither when the account signs out, nor for the next guest.
  storage.clearAllWorkspaceClientData();
  browser.signIn(null);
  before.splice(0, before.length, ...keysOf(browser));
  await check();
  assert.equal(createWorkOwner().access(), 'open', 'what a guest opens after that is theirs');
});

test('a tab that never looked before the account signed out writes nothing back', async (t) => {
  for (const kept of [true, false]) {
    const { browser, owner, typeOn, signInElsewhere } = await setUp(t);
    signInElsewhere(ANN, kept);
    storage.clearAllWorkspaceClientData();
    browser.signIn(null);
    assert.equal(owner.access(), 'discarded');
    typeOn();
    assert.deepEqual(keysOf(browser).filter((key) => /^ezcv_(guest|user):/.test(key)), []);
    assert.ok(!keysOf(browser).some((key) => browser.local.getItem(key)?.includes('ann')), 'and no word of who it was');
  }
});

test('nobody was asked: the work stays the guest\'s and is not sent for the account', async (t) => {
  const { browser, owner, typeOn, signInElsewhere } = await setUp(t);
  signInElsewhere(ANN, null);
  assert.deepEqual([owner.access(), owner.handover()], ['other-account', null]);
  assert.deepEqual(typeOn(), [true, true, true]);
  assert.deepEqual(keysOf(browser).filter((key) => key.startsWith('ezcv_user:')), []);
});

test('a refused sign-in changes nothing for the other tab', async (t) => {
  const { owner } = await setUp(t);
  noteGuestChoice(false);
  assert.equal(owner.access(), 'open');
  forgetGuestChoice();
  settleGuestWork();
  assert.equal(owner.access(), 'open');
});

test('without "remember me" the second tab finds the document the first one sends', async (t) => {
  const { browser, server, doc, owner, signInElsewhere } = await setUp(t, { isOffline: true });
  signInElsewhere({ id: 'ann' }, true);
  // Each tab has a session storage of its own, and only the first one got the work.
  const first = browser.session;
  const second = memoryStorage();
  browser.session = second;
  assert.equal(owner.access(), 'open');
  const saving = saveWorkspaceDocument(doc.id, { content: cv('gõ sau') });
  browser.session = first;
  await fetchWorkspaceDocuments();
  browser.session = second;
  assert.equal((await saving).source, 'server');
  assert.deepEqual(server.active('ann').map((item) => item.content), [cv('gõ sau')]);
});
