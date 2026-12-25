/** Whose a guest's work is: at the first visit, with data of an older version, and after its end. */

import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import {
  interrupt,
  limitRoom,
  memoryStorage,
  resolveSourceImports,
  skipRetryPauses,
  stubBrowser,
} from '../../../../lib/workspace/__tests__/stub-browser.ts';
import { stubServer } from '../../../../lib/workspace/__tests__/stub-server.ts';

resolveSourceImports();
const { openEditor } = await import('./open-editor.ts');
const { createWorkOwner } = await import('../../../../lib/workspace/work-owner.ts');
const { noteGuestChoice, settleGuestWork } = await import('../../../../lib/workspace/guest-handover.ts');
const { getLocalDocuments } = await import('../../../../lib/workspace-store.ts');
const { clearWorkspaceFor } = await import('../../../../lib/workspace/ended-workspace.ts');
const { continueAsGuest } = await import('../../../../lib/auth/ended-session.ts');

const ANN = { id: 'ann', rememberMe: true };
const DRAFT = 'ezcv_guest:active_draft_v1';
const draftOf = (fullName: string) =>
  JSON.stringify({ id: 'mau', title: 'CV', templateId: 't', content: { personalInfo: { fullName } }, unsent: true, serverUpdatedAt: null });
const all = (...areas: Storage[]) =>
  areas.map((area) => Array.from({ length: area.length }, (_, index) => area.getItem(area.key(index)!)).join()).join();

beforeEach(() => continueAsGuest());

test('two tabs that start at the same moment both keep saving', async (t) => {
  for (const isFirstVisit of [true, false]) {
    for (let at = 0, isInside = true; isInside; at++) {
      const { local } = stubBrowser(t);
      if (!isFirstVisit) local.setItem(DRAFT, draftOf('từ bản cũ'));
      const owners: ReturnType<typeof createWorkOwner>[] = [];
      const start = () => {
        settleGuestWork();
        owners.push(createWorkOwner());
      };
      isInside = interrupt(local, at, start, start);
      if (!isInside) start();
      for (const owner of owners) {
        assert.deepEqual([owner.access(), owner.handover()], ['open', null], `interrupted at ${at}`);
        assert.ok(owner.scope().storage);
      }
      const editor = await openEditor();
      assert.equal(editor.screen(), isFirstVisit ? '' : 'từ bản cũ');
    }
  }
});

test('two tabs that end the same guest at the same moment do not end the next one', (t) => {
  for (let at = 0, isInside = true; isInside; at++) {
    const { local, signIn } = stubBrowser(t);
    local.setItem(DRAFT, draftOf('khách'));
    const old = createWorkOwner();
    noteGuestChoice(false);
    signIn(ANN);
    let next: ReturnType<typeof createWorkOwner> | undefined;
    isInside = interrupt(local, at, () => {
      settleGuestWork();
      signIn(null);
      continueAsGuest();
      next = createWorkOwner();
      signIn(ANN);
    }, settleGuestWork);
    signIn(null);
    continueAsGuest();
    assert.equal(old.access(), 'discarded', `interrupted at ${at}`);
    if (next) assert.equal(next.access(), 'open', `interrupted at ${at}`);
  }
});

test('site data that was wiped by hand does not stop an open editor from saving', async (t) => {
  const { local } = stubBrowser(t);
  clearWorkspaceFor('guest-reset');
  const editor = await openEditor();
  local.clear();
  assert.equal(editor.owner.access(), 'open');
  assert.deepEqual(editor.keepHere('gõ tiếp'), [true, true, true]);
  // From here on they are the guest who is here, and end with that one.
  clearWorkspaceFor('guest-reset');
  assert.equal(editor.owner.access(), 'discarded');
});

test('a shared computer tab of an older version belongs to the guest of that time', async (t) => {
  for (const kept of [true, false]) {
    skipRetryPauses(t);
    const browser = stubBrowser(t);
    const server = stubServer(browser);
    const [first, second] = [browser.session, memoryStorage()];
    second.setItem('ezcv_shared_pc_mode', '1');
    second.setItem(DRAFT, draftOf('của tab dùng chung'));

    // Not looked at while somebody signs in elsewhere.
    noteGuestChoice(kept);
    server.signIn(ANN);
    settleGuestWork();
    browser.session = second;
    settleGuestWork();
    assert.equal((await openEditor()).screen(), kept ? 'của tab dùng chung' : '');

    second.setItem('ezcv_shared_pc_mode', '1');
    second.setItem(DRAFT, draftOf('của tab dùng chung'));
    clearWorkspaceFor('expired');
    browser.signIn(null);
    continueAsGuest();
    assert.equal((await openEditor()).screen(), '', 'the next guest at that tab');
    assert.deepEqual(getLocalDocuments(), []);

    // What the first tab deletes goes here too, the next time this tab looks.
    second.setItem('ezcv_shared_pc_mode', '1');
    (await openEditor()).keepHere('của khách sau');
    browser.session = first;
    clearWorkspaceFor('guest-reset');
    browser.session = second;
    settleGuestWork();
    assert.ok(!all(second).includes('khách sau'));
    browser.session = first;
  }
});

test('kept work that did not fit waits for its account, out of the next guest’s sight', async (t) => {
  skipRetryPauses(t);
  const browser = stubBrowser(t);
  const server = stubServer(browser);
  browser.local.setItem(DRAFT, draftOf('chưa vừa chỗ'));
  noteGuestChoice(true);
  server.signIn({ id: 'ann' });
  const makeRoom = limitRoom(browser.session, 20);
  settleGuestWork();
  assert.ok(all(browser.local).includes('chưa vừa chỗ'));

  clearWorkspaceFor('expired');
  browser.signIn(null);
  continueAsGuest();
  settleGuestWork();
  const next = await openEditor();
  assert.equal(next.screen(), '');
  next.keepHere('khách sau');
  noteGuestChoice(true);
  server.signIn({ id: 'bob', rememberMe: true });
  settleGuestWork();
  assert.equal((await openEditor()).screen(), 'khách sau');

  makeRoom();
  server.signIn({ id: 'ann' });
  settleGuestWork();
  assert.equal((await openEditor()).screen(), 'chưa vừa chỗ');
  assert.ok(!all(browser.local).includes('chưa vừa chỗ'));
});
