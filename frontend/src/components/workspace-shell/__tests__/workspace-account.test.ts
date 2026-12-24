import assert from 'node:assert/strict';
import test from 'node:test';

import { workspaceAccount } from '../workspace-account.ts';

test('nobody signed in: the CVs are on this device, and the action is to sign in', () => {
  assert.deepEqual(workspaceAccount(null), {
    kind: 'guest',
    hint: 'guestLocalHint',
    signIn: { href: '/login', label: 'signInToSync' },
  });
});

test('a guest session on the server: the action is to save it as an account', () => {
  assert.deepEqual(workspaceAccount({ name: 'Guest', isAnonymous: true }), {
    kind: 'guest',
    hint: 'guestUnsavedHint',
    signIn: { href: '/register', label: 'saveGuestAccount' },
  });
});

test('a signed-in user has a name and a handle', () => {
  const user = { name: 'Tuấn Anh', username: 'tuananh', isAnonymous: false };
  assert.deepEqual(workspaceAccount(user), { kind: 'user', name: 'Tuấn Anh', handle: '@tuananh' });
});

test('missing parts of a signed-in user leave no empty name or handle', () => {
  assert.deepEqual(workspaceAccount({ name: ' ', username: 'an' }), { kind: 'user', name: 'an', handle: '@an' });
  assert.deepEqual(workspaceAccount({ name: 'An' }), { kind: 'user', name: 'An', handle: '@user' });
});
