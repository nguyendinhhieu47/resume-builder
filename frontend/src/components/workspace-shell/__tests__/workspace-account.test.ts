import assert from 'node:assert/strict';
import test from 'node:test';

import { workspaceAccount } from '../workspace-account.ts';

test('nobody signed in: the CVs are on this device, and the action is to sign in', () => {
  assert.deepEqual(workspaceAccount(null, false), {
    kind: 'guest',
    hint: 'guestLocalHint',
    signIn: { href: '/login', label: 'signInToSync' },
  });
});

test('a guest session on the server: the action is to save it as an account', () => {
  assert.deepEqual(workspaceAccount({ name: 'Guest', isAnonymous: true }, false), {
    kind: 'guest',
    hint: 'guestUnsavedHint',
    signIn: { href: '/register', label: 'saveGuestAccount' },
  });
});

test('shared computer mode: CVs kept by this tab only are never said to be saved on the device', () => {
  const account = workspaceAccount(null, true);
  assert.equal(account.kind === 'guest' && account.hint, 'guestSharedHint');
});

test('shared computer mode does not change what a server guest is told', () => {
  const guest = { name: 'Guest', isAnonymous: true };
  assert.deepEqual(workspaceAccount(guest, true), workspaceAccount(guest, false));
});

test('a signed-in user has a name and a handle', () => {
  const user = { name: 'Tuấn Anh', username: 'tuananh', isAnonymous: false };
  assert.deepEqual(workspaceAccount(user, true), { kind: 'user', name: 'Tuấn Anh', handle: '@tuananh' });
});

test('missing parts of a signed-in user leave no empty name or handle', () => {
  assert.deepEqual(workspaceAccount({ name: ' ', username: 'an' }, false), { kind: 'user', name: 'an', handle: '@an' });
  assert.deepEqual(workspaceAccount({ name: 'An' }, false), { kind: 'user', name: 'An', handle: '@user' });
});
