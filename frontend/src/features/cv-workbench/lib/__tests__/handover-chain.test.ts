/** A tab that slept through one handover and is there for the next. Nothing is broadcast here. */

import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import { memoryStorage, resolveSourceImports, skipRetryPauses, stubBrowser } from '../../../../lib/workspace/__tests__/stub-browser.ts';
import { stubServer } from '../../../../lib/workspace/__tests__/stub-server.ts';

resolveSourceImports();
const { openEditor } = await import('./open-editor.ts');
const { noteGuestChoice, settleGuestWork } = await import('../../../../lib/workspace/guest-handover.ts');
const { createWorkspaceDocument, fetchWorkspaceDocuments, getLocalDocuments, setSharedPcMode } = await import('../../../../lib/workspace-store.ts');
const { clearAllWorkspaceClientData } = await import('../../../../lib/workspace/storage.ts');
const { clearWorkspaceFor } = await import('../../../../lib/workspace/ended-workspace.ts');
const { continueAsGuest } = await import('../../../../lib/auth/ended-session.ts');

const FIRST = 'chữ của người thứ nhất';
const ANN = { id: 'ann', rememberMe: true };
const BOB = { id: 'bob', rememberMe: true };
const make = (name: string) =>
  createWorkspaceDocument({ docType: 'resume', title: 'CV', content: { personalInfo: { fullName: name } } as never });

beforeEach(() => {
  continueAsGuest();
  clearAllWorkspaceClientData();
});

function setUp(t: { after: (fn: () => void) => void }) {
  skipRetryPauses(t);
  const browser = stubBrowser(t);
  const server = stubServer(browser);
  const [first, second] = [browser.session, memoryStorage()];
  const guest = (id: string) => server.signIn({ id, isAnonymous: true });
  const signIn = (guestId: string, user: typeof ANN, kept: boolean) => {
    noteGuestChoice(kept);
    if (kept) server.merge(guestId, user.id);
    else for (const [id, doc] of server.docs) if (doc.userId === guestId) server.docs.delete(id);
    server.signIn(user);
    settleGuestWork();
  };
  /** Of both tabs, without the first person's own account. */
  const isLeaked = () =>
    [browser.local, first, second].some((area) =>
      Array.from({ length: area.length }, (_, index) => area.key(index)!).some(
        (key) => !key.startsWith('ezcv_user:ann:') && area.getItem(key)!.includes(FIRST),
      ),
    ) || [...server.docs.values()].some((doc) => doc.userId !== 'ann' && JSON.stringify(doc).includes(FIRST));
  return { browser, server, first, second, guest, signIn, isLeaked };
}

for (const isDocument of [true, false]) {
  for (const annKeeps of [true, false]) {
    for (const annLeaves of ['signs out', 'expires'] as const) {
      for (const bobKeeps of [true, false]) {
        const name = `${isDocument ? 'a document' : 'not a document yet'}; Ann ${annKeeps ? 'keeps' : 'does not keep'} and ${annLeaves}; Bob ${bobKeeps ? 'keeps' : 'does not keep'}`;
        test(`only the handover of its own guest is followed: ${name}`, async (t) => {
          const { browser, server, first, second, guest, signIn, isLeaked } = setUp(t);
          guest('guest-a');
          const doc = isDocument ? await make(FIRST) : null;
          browser.session = second;
          const editor = await openEditor(doc?.id);
          editor.keepHere(FIRST);

          browser.session = first;
          signIn('guest-a', ANN, annKeeps);
          if (annLeaves === 'signs out') clearWorkspaceFor('logout');
          browser.signIn(null);
          continueAsGuest();
          guest('guest-b');
          await make('CV của người thứ hai');
          signIn('guest-b', BOB, bobKeeps);
          assert.equal(isLeaked(), false, 'before the old tab wakes up');

          browser.session = second;
          // Ann kept it, and nobody has deleted what waits for them here: so does this.
          const isAnns = annKeeps && annLeaves === 'expires';
          const access = isAnns ? ['other-account', 'kept'] : ['discarded', 'discarded'];
          assert.deepEqual([editor.owner.access(), editor.owner.handover()], access);
          assert.deepEqual(editor.keepHere(FIRST), [isAnns, isAnns, isAnns]);
          assert.notEqual((await editor.send()).status, 'saved');
          if (!isDocument) await assert.rejects(editor.ensurePersisted());
          assert.equal(editor.screen(), FIRST, 'it stays on the screen');
          await fetchWorkspaceDocuments();
          assert.equal(isLeaked(), false);
          assert.equal((await openEditor()).screen(), '', 'Bob’s builder is empty');
          assert.equal(server.active('bob').length, bobKeeps ? 1 : 0);

          // The next guest is not the first one either.
          clearWorkspaceFor('logout');
          guest('guest-c');
          assert.equal(editor.owner.access(), isAnns ? 'signed-out' : 'discarded');
        });
      }
    }
  }
}

test('without a handover in between, another guest does not get what the first one left open', async (t) => {
  const { browser, guest, second, first, isLeaked } = setUp(t);
  guest('guest-a');
  browser.session = second;
  const editor = await openEditor();
  editor.keepHere(FIRST);
  browser.session = first;
  clearWorkspaceFor('guest-reset');
  guest('guest-b');
  browser.session = second;
  assert.equal(editor.owner.access(), 'discarded');
  editor.keepHere(FIRST);
  assert.equal(isLeaked(), false);
});

test('news from another tab that comes late takes nothing from whoever is here by then', async (t) => {
  for (const event of ['guest-reset', 'logout'] as const) {
    const { guest, signIn } = setUp(t);
    clearWorkspaceFor(event);
    guest('guest-b');
    const editor = await openEditor();
    editor.keepHere('của người mới');
    clearWorkspaceFor(event, { isElsewhere: true });
    assert.equal(editor.owner.access(), 'open');
    assert.equal((await openEditor()).screen(), 'của người mới');
    signIn('guest-b', BOB, true);
    clearWorkspaceFor(event, { isElsewhere: true });
    assert.equal((await openEditor()).screen(), 'của người mới', 'also in an account');
  }
});

test('in shared computer mode a tab’s own part goes to nobody but the account that was chosen', async (t) => {
  for (const isAnnBack of [true, false]) {
    const { browser, server, first, second, guest, signIn, isLeaked } = setUp(t);
    guest('guest-a');
    for (const tab of [first, second]) {
      browser.session = tab;
      setSharedPcMode(true);
    }
    const editor = await openEditor();
    editor.keepHere(FIRST);

    browser.session = first;
    signIn('guest-a', ANN, true);
    if (isAnnBack) {
      // The usual case: the second tab is looked at while Ann is here.
      browser.session = second;
      settleGuestWork();
      assert.equal(editor.owner.access(), 'open');
      assert.equal((await openEditor()).screen(), FIRST);
    } else {
      clearWorkspaceFor('logout');
      guest('guest-b');
      setSharedPcMode(true);
      await make('CV của người thứ hai');
      signIn('guest-b', BOB, true);
      browser.session = second;
      settleGuestWork();
      assert.equal(editor.owner.access(), 'discarded');
      await fetchWorkspaceDocuments();
      assert.ok(!JSON.stringify([getLocalDocuments(), ...server.docs.values()]).includes(FIRST));
      // And the next guest who sits down at that very tab finds nothing.
      clearWorkspaceFor('logout', { isElsewhere: true });
      browser.signIn(null);
      assert.equal((await openEditor()).screen(), '');
      assert.equal(isLeaked(), false);
    }
    first.clear();
    second.clear();
    clearAllWorkspaceClientData();
    continueAsGuest();
  }
});
