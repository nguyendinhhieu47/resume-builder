import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import type { CvDetail } from '../../../../contracts/cv.contract.ts';
import { resolveSourceImports, stubBrowser } from '../../../../lib/workspace/__tests__/stub-browser.ts';

resolveSourceImports();
const { continueAsGuest } = await import('../../../../lib/auth/ended-session.ts');
const { clearWorkspaceFor } = await import('../../../../lib/workspace/ended-workspace.ts');
const { registerWorkspaceCleanupHook } = await import('../../../../lib/workspace/storage.ts');
const { createWorkOwner } = await import('../../../../lib/workspace/work-owner.ts');
const { createWriteLog } = await import('../document-sync.ts');
const { isOnlyOnPage, writeDraft } = await import('../draft-store.ts');
const { createPendingKeywords } = await import('../pending-keywords.ts');
const { addPendingOnLeave } = await import('../pending-on-leave.ts');
const { createSaveSession } = await import('../save-session.ts');

const ANN = { id: 'ann', rememberMe: true };
const WORD = 'từ khóa đang gõ';

beforeEach(() => continueAsGuest());

/** A tag field with a text in it, and what `use-cv-save.ts` does about the CV around it. */
function openForm(t: { after: (fn: () => void) => void }) {
  const cv = { id: 'doc-1', title: 'CV', templateId: 't', content: { skills: [] } } as unknown as CvDetail;
  const session = createSaveSession({ cv, dirty: false, atsScore: 0, atsScoredCv: cv, documentId: 'doc-1', owner: createWorkOwner() });
  session.hydrated = true;
  const writeLog = createWriteLog();
  const pending = createPendingKeywords({
    add: (_id, keyword) => {
      session.cv = { ...session.cv, content: { ...session.cv.content, skills: [{ name: 'S', keywords: [keyword] }] } } as unknown as CvDetail;
      session.dirty = true;
    },
    onChange: () => {},
    later: () => {},
  });
  t.after(addPendingOnLeave(pending, { atOnce: (change) => change(), getOwner: () => session.owner }));
  t.after(registerWorkspaceCleanupHook((whose) => {
    if (whose === 'guest' && !session.owner.isGuest) return;
    session.clearedCv = session.cv;
  }));
  const onHide = () => void (session.dirty && writeDraft(session, writeLog, session.cv));
  const onUnload = (event: Event) => void (isOnlyOnPage(session, writeLog) && event.preventDefault());
  window.addEventListener('pagehide', onHide);
  window.addEventListener('beforeunload', onUnload);
  pending.setText('s', WORD);
  return {
    session,
    hide: () => void window.dispatchEvent(new Event('pagehide')),
    /** Whether closing the page is asked about. */
    isAsked: () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })),
  };
}

const everything = (...storages: Storage[]) =>
  storages.flatMap((storage) => Array.from({ length: storage.length }, (_, i) => `${storage.key(i)} ${storage.getItem(storage.key(i)!)}`));
const withWord = (...storages: Storage[]) => everything(...storages).filter((entry) => entry.includes(WORD));

test('a text not added yet is in the draft that closing the page writes', (t) => {
  const { local } = stubBrowser(t);
  openForm(t).hide();
  assert.equal(withWord(local).length, 1);
});

for (const [name, isAccount, event] of [
  ['a guest reset', false, 'guest-reset'],
  ['a sign-out', true, 'logout'],
  ['a sign-out while a guest’s CV is open', false, 'logout'],
] as const) {
  for (const isElsewhere of [false, true]) {
    test(`after ${name}${isElsewhere ? ' in another tab' : ''} it is written nowhere, and nobody is asked about it`, (t) => {
      const browser = stubBrowser(t);
      if (isAccount) browser.signIn(ANN);
      const form = openForm(t);
      if (isAccount) browser.signIn(null);
      if (isElsewhere) clearWorkspaceFor(event);
      clearWorkspaceFor(event, { isElsewhere });
      const before = everything(browser.local, browser.session);
      assert.equal(form.isAsked(), false);
      form.hide();
      assert.equal(form.session.cv, form.session.clearedCv);
      assert.deepEqual(everything(browser.local, browser.session), before);
    });
  }
}

test('a session that ran out keeps it, for its author', (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  const form = openForm(t);
  browser.signIn(null);
  clearWorkspaceFor('expired');
  form.hide();
  const [entry, ...more] = withWord(browser.local, browser.session);
  assert.match(entry, /^ezcv_user:ann:/);
  assert.deepEqual(more, []);
});

test('an account’s CV that waits for its author keeps it when a guest starts anew', (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  const form = openForm(t);
  browser.signIn(null);
  clearWorkspaceFor('expired');
  continueAsGuest();
  clearWorkspaceFor('guest-reset');
  form.hide();
  assert.match(withWord(browser.local, browser.session)[0], /^ezcv_user:ann:/);
});

test('with no room in the browser, closing the page asks because of it', (t) => {
  const browser = stubBrowser(t);
  const form = openForm(t);
  browser.local.setItem = () => {
    throw new Error('QuotaExceededError');
  };
  assert.equal(form.isAsked(), true);
});
