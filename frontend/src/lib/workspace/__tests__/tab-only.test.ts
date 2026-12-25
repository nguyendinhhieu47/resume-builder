import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveSourceImports, stubBrowser } from './stub-browser.ts';

resolveSourceImports();
const { goesWithTab, watchTabOnlyWork, workPlace } = await import('../tab-only.ts');
const { saveLocalDocuments } = await import('../local-documents.ts');
const { documentScopedKey, setSharedPcMode, WORKSPACE_KEYS, writeScopedJson } = await import('../storage.ts');
const { createWorkOwner } = await import('../work-owner.ts');
const { continueAsGuest } = await import('../../auth/ended-session.ts');

const TAB_ANN = { id: 'ann', rememberMe: false };
const ANN = { id: 'ann', rememberMe: true };
const docOf = (over = {}) => ({ id: 'd1', title: 'CV', content: {}, updatedAt: '2026-12-25T00:00:00Z', ...over }) as never;
const isAsked = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

test('without "remember me", and on a shared computer, work is kept in the tab only', (t) => {
  const browser = stubBrowser(t);
  continueAsGuest();
  assert.equal(workPlace(), 'device');
  setSharedPcMode(true);
  assert.equal(workPlace(), 'tab');
  setSharedPcMode(false);
  browser.signIn(TAB_ANN);
  assert.equal(workPlace(), 'tab');
  assert.equal(goesWithTab(createWorkOwner(), true), true);
  assert.equal(goesWithTab(createWorkOwner(), false), false, 'the moment before a save');
  browser.signIn(ANN);
  assert.equal(workPlace(), 'device');
  assert.equal(goesWithTab(createWorkOwner(), true), false);
});

test('closing the tab asks while it holds the only copy, also after the editor was left', (t) => {
  const browser = stubBrowser(t);
  watchTabOnlyWork();
  for (const [user, expected] of [[TAB_ANN, true], [ANN, false]] as const) {
    browser.signIn(user);
    saveLocalDocuments([docOf()]);
    assert.equal(isAsked(), false, 'the server has it');
    saveLocalDocuments([docOf({ localEdit: { serverUpdatedAt: null } })]);
    assert.equal(isAsked(), expected);
    saveLocalDocuments([docOf()]);
    writeScopedJson(documentScopedKey(WORKSPACE_KEYS.letterUnsent, 'd1'), [{ id: 'u' }]);
    assert.equal(isAsked(), expected, 'a letter’s offered text');
    writeScopedJson(documentScopedKey(WORKSPACE_KEYS.letterUnsent, 'd1'), []);
    const question = documentScopedKey(WORKSPACE_KEYS.chatQuestion, 'd1');
    writeScopedJson(question, { text: 'Viết lại giúp tôi', files: [] });
    assert.equal(isAsked(), expected, 'a question to the AI that came back');
    writeScopedJson(question, { text: 'Viết lại', files: [], isTyped: true });
    assert.equal(isAsked(), false, 'a question that was never sent');
    writeScopedJson(question, { text: ' ', files: ['cv.pdf'] });
    assert.equal(isAsked(), false, 'only the name of a file');
    browser.session.clear();
    browser.local.clear();
  }
});

test('a draft that was not sent counts, whoever it belongs to, but not in the moment before its save', (t) => {
  const browser = stubBrowser(t);
  watchTabOnlyWork();
  const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
  const asks = (key: string, value: unknown, storage = browser.session) => {
    storage.setItem(key, JSON.stringify(value));
    const isAnswer = isAsked();
    storage.removeItem(key);
    return isAnswer;
  };
  for (const user of [null, TAB_ANN, ANN]) {
    browser.signIn(user);
    for (const whose of ['ezcv_user:ann:', 'ezcv_user:bob:', 'ezcv_guest:', 'ezcv_guest-2:']) {
      for (const [name, flag] of [['active_draft_v1', 'unsent'], ['cover_letter_draft_v1:new:x', 'pending'], ['cover_letter_draft_v1:d1', 'pending']]) {
        const key = whose + name;
        assert.equal(asks(key, { [flag]: true, draftSavedAt: ago(500) }), false, 'just typed');
        assert.equal(asks(key, { [flag]: true, draftSavedAt: ago(500), unreached: true }), true, 'refused');
        assert.equal(asks(key, { [flag]: true, draftSavedAt: ago(5000) }), true, 'waiting for long');
        assert.equal(asks(key, { [flag]: false, draftSavedAt: ago(5000), unreached: true }), false, 'sent');
        assert.equal(asks(key, { [flag]: true, draftSavedAt: ago(5000) }, browser.local), false, 'kept on the device');
      }
      assert.equal(asks(`${whose}documents_v1`, [docOf({ localEdit: {} })]), true);
    }
    assert.equal(asks('ezcv_user:ann:ai_chat_history_v1:d1', [{ pending: true }]), false);
    browser.session.setItem('ezcv_user:ann:active_draft_v1', '{');
    assert.equal(isAsked(), false, 'not readable');
    browser.session.clear();
  }
});
