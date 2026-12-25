import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import { continueAsGuest } from '../../auth/ended-session.ts';
import { stubBrowser } from './stub-browser.ts';
import { createWorkOwner, readScopeJson, removeScopeKey, writeScopeRaw } from '../work-owner.ts';

const ANN = { id: 'ann', rememberMe: true };

beforeEach(() => continueAsGuest());

test('the work of a signed-in person stays theirs when the session ends', (t) => {
  const { signIn, local, session } = stubBrowser(t);
  signIn(ANN);
  const owner = createWorkOwner();
  assert.equal(owner.access(), 'open');

  for (const next of [null, { id: 'g1', isAnonymous: true }]) {
    signIn(next);
    assert.equal(owner.access(), 'signed-out');
    assert.equal(owner.scope().prefix, 'ezcv_user:ann:');
    assert.equal(owner.scope().storage, local);
  }
  signIn({ id: 'bob' });
  assert.equal(owner.access(), 'other-account');
  assert.equal(owner.scope().prefix, 'ezcv_user:ann:');

  // Back, this time without "remember me".
  signIn({ id: 'ann', rememberMe: false });
  assert.equal(owner.access(), 'open');
  assert.equal(owner.scope().storage, session);
});

test('a guest stays the same person as another guest, and after signing up', (t) => {
  const { signIn } = stubBrowser(t);
  const owner = createWorkOwner();
  assert.equal(owner.isGuest, true);
  signIn({ id: 'g1', isAnonymous: true });
  assert.equal(owner.access(), 'open');
  signIn(null);
  assert.equal(owner.access(), 'open');
  signIn({ id: 'g2', isAnonymous: true });
  assert.equal(owner.access(), 'open');
  // Signing up keeps the guest's id.
  signIn({ id: 'g2' });
  assert.equal(owner.access(), 'open');
  assert.equal(owner.scope().prefix, 'ezcv_user:g2:');
});

test('a guest\'s work does not go to an account that signs in later', (t) => {
  const { signIn } = stubBrowser(t);
  signIn({ id: 'g1', isAnonymous: true });
  const owner = createWorkOwner();
  signIn(ANN);
  assert.equal(owner.access(), 'other-account');
  assert.equal(owner.scope().prefix, 'ezcv_guest:');
});

test('one person\'s data is found whether or not they chose "remember me" this time', (t) => {
  const { signIn, local, session } = stubBrowser(t);
  signIn(ANN);
  const owner = createWorkOwner();
  assert.equal(writeScopeRaw(owner.scope(), 'x', '1'), true);
  signIn({ id: 'ann', rememberMe: false });
  assert.equal(readScopeJson(owner.scope(), 'x', 0), 1);

  // One copy only: an old one must not come back later.
  writeScopeRaw(owner.scope(), 'x', '2');
  assert.equal(session.getItem('ezcv_user:ann:x'), '2');
  assert.equal(local.getItem('ezcv_user:ann:x'), null);
  removeScopeKey(owner.scope(), 'x');
  assert.equal(readScopeJson(owner.scope(), 'x', 0), 0);
});

test('what is opened after a session ended is the work of that account until somebody chooses', (t) => {
  for (const rememberMe of [true, false]) {
    const { signIn, local, session } = stubBrowser(t);
    signIn({ id: 'ann', rememberMe });
    createWorkOwner();
    signIn(null);
    const owner = createWorkOwner();
    assert.deepEqual([owner.isGuest, owner.access(), owner.scope().prefix], [false, 'signed-out', 'ezcv_user:ann:']);
    // Not where the next person of a shared computer would leave it.
    assert.equal(owner.scope().storage, rememberMe ? local : session);
    signIn({ id: 'ann', rememberMe });
    assert.equal(owner.access(), 'open');
    signIn(null);

    continueAsGuest();
    const next = createWorkOwner();
    assert.deepEqual([next.isGuest, next.access(), next.scope().prefix], [true, 'open', 'ezcv_guest:']);
    assert.equal(owner.access(), 'signed-out');
  }
});
