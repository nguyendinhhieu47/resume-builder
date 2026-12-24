import assert from 'node:assert/strict';
import test from 'node:test';

import { stubBrowser } from './stub-browser.ts';
import { clearWorkspaceFor } from '../ended-workspace.ts';
import { registerWorkspaceCleanupHook } from '../storage.ts';

const put = (storage: Storage, values: Record<string, unknown>) => {
  for (const [key, value] of Object.entries(values)) storage.setItem(key, JSON.stringify(value));
};
const keys = (storage: Storage) => Array.from({ length: storage.length }, (_, index) => storage.key(index)).sort();
const ids = (storage: Storage, key: string) =>
  (JSON.parse(storage.getItem(key) ?? '[]') as { id: string }[]).map((item) => item.id);

test('an ended session clears only what the server also has', (t) => {
  const { local, session } = stubBrowser(t);
  const unsent = {
    'ezcv_user:ann:versions_v1': [{ id: 'v' }],
    'ezcv_user:ann:document_versions_v1:d1': [{ id: 'v' }],
    'ezcv_user:ann:document_target_jd_v1:d1': 'jd',
    'ezcv_user:ann:cover_letter_draft_v1': { id: 'new', pending: true },
    'ezcv_user:ann:cover_letter_unsent_v1:d2': [{ id: 'u' }],
    'ezcv_user:ann:applications_deleting_v1': ['a9'],
    'ezcv_user:ann:ai_chat_history_v1': { d1: [] },
    'ezcv_guest:cover_letter_draft_v1': { id: 'guest' },
    theme: 'dark',
  };
  put(local, {
    ...unsent,
    'ezcv_user:ann:documents_v1': [
      { id: 'synced' },
      { id: 'edited', localEdit: { serverUpdatedAt: 't' } },
      { id: 'offline', localEdit: { serverUpdatedAt: null } },
    ],
    'ezcv_user:ann:applications_v1': [{ id: 'a1', userId: 'ann' }, { id: 'a2' }],
    'ezcv_user:ann:active_draft_v1': { id: 'd1', unsent: false },
    // The draft of a letter that is saved.
    'ezcv_user:ann:cover_letter_draft_v1:d2': { id: 'd2', pending: false, draftSavedAt: 't' },
  });
  put(session, {
    'ezcv_user:bob:documents_v1': [{ id: 'synced' }],
    'ezcv_user:bob:active_draft_v1': { id: 'd1', unsent: true },
  });
  let clearings = 0;
  t.after(registerWorkspaceCleanupHook(() => (clearings += 1)));
  let endings = 0;
  t.after(registerWorkspaceCleanupHook(() => (endings += 1), { whenSessionEnds: true }));

  clearWorkspaceFor('expired');
  assert.deepEqual(ids(local, 'ezcv_user:ann:documents_v1'), ['edited', 'offline']);
  assert.deepEqual(ids(local, 'ezcv_user:ann:applications_v1'), ['a2']);
  assert.deepEqual(
    keys(local),
    [...Object.keys(unsent), 'ezcv_user:ann:documents_v1', 'ezcv_user:ann:applications_v1'].sort(),
  );
  assert.deepEqual(keys(session), ['ezcv_user:bob:active_draft_v1']);
  // An open editor keeps its unsaved text; keys and previews in memory do not wait for the next person.
  assert.deepEqual([clearings, endings], [0, 1]);
});

/** A random id: whoever works here next is somebody else. */
const NEXT_GUEST = 'ezcv_work_id_v1';

test('another tab signing in keeps unsent work; signing out by choice clears everything', (t) => {
  const { local } = stubBrowser(t);
  const draft = { 'ezcv_user:ann:active_draft_v1': { id: 'd1', unsent: true } };
  put(local, draft);
  clearWorkspaceFor('login');
  assert.equal(local.length, 1);
  clearWorkspaceFor('logout');
  assert.deepEqual(keys(local), [NEXT_GUEST]);
});

test("a guest who clears their session does not take an account's unsent work with it", (t) => {
  const { local, signIn } = stubBrowser(t);
  signIn({ id: 'g1', isAnonymous: true });
  put(local, {
    'ezcv_user:ann:active_draft_v1': { id: 'd1', unsent: true },
    'ezcv_guest:documents_v1': [{ id: 'x' }],
    'ezcv_guest:cover_letter_draft_v1': { id: 'y' },
  });
  // An open editor asks whose work was cleared: that of a signed-out account still has to be kept.
  const cleared: string[] = [];
  t.after(registerWorkspaceCleanupHook((whose) => cleared.push(whose)));
  clearWorkspaceFor('guest-reset');
  assert.deepEqual(keys(local), ['ezcv_user:ann:active_draft_v1', NEXT_GUEST]);
  clearWorkspaceFor('logout');
  assert.deepEqual(cleared, ['guest', 'everyone']);
});
