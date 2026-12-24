import assert from 'node:assert/strict';
import test from 'node:test';

import type { AuthUser } from '../../../contracts/auth.contract.ts';
import type { AccountSnapshot } from '../account-store.ts';
import { emailState, isEmailNotVerified, isPublishBlocked } from '../email-confirmation.ts';

const account = {
  id: 'u1',
  isAnonymous: false,
  emailVerified: false,
  emailServiceEnabled: true,
} as AuthUser;
const ready = (part: Partial<AuthUser> = {}): AccountSnapshot => ({
  status: 'ready',
  account: { ...account, ...part },
});

test('only a registered account on a server that sends email has something to confirm', () => {
  assert.equal(emailState(ready()), 'unconfirmed');
  assert.equal(emailState(ready({ emailVerified: true })), 'settled');
  assert.equal(emailState(ready({ emailServiceEnabled: false })), 'settled');
  assert.equal(emailState(ready({ isAnonymous: true })), 'settled');
  assert.equal(emailState({ status: 'signed-out', account: null }), 'settled');
});

test('before the account is known nothing is said about it', () => {
  assert.equal(emailState({ status: 'loading', account: null }), 'unknown');
  assert.equal(emailState({ status: 'unavailable', account: null }), 'unknown');
});

test('only a private document of somebody unconfirmed cannot be published', () => {
  assert.equal(isPublishBlocked({ isPublic: false, email: 'unconfirmed', refusal: null }), true);
  assert.equal(isPublishBlocked({ isPublic: true, email: 'unconfirmed', refusal: null }), false);
  assert.equal(isPublishBlocked({ isPublic: false, email: 'settled', refusal: null }), false);
  // The server decides while the account is not known.
  assert.equal(isPublishBlocked({ isPublic: false, email: 'unknown', refusal: null }), false);
});

test('a refusal of the server stands until the account becomes confirmed', () => {
  const blocked = (email: 'unknown' | 'unconfirmed' | 'settled', emailThen: typeof email) =>
    isPublishBlocked({ isPublic: false, email, refusal: { emailThen } });
  assert.equal(blocked('unknown', 'unknown'), true);
  assert.equal(blocked('unconfirmed', 'unknown'), true);
  // Confirmed since, in another tab.
  assert.equal(blocked('settled', 'unconfirmed'), false);
  assert.equal(blocked('settled', 'unknown'), false);
  // The account said confirmed already and the server still refused.
  assert.equal(blocked('settled', 'settled'), true);
});

test('the refusal is read from the error or from what caused it', () => {
  const refusal = { status: 403, code: 'EMAIL_NOT_VERIFIED' };
  assert.equal(isEmailNotVerified(refusal), true);
  assert.equal(isEmailNotVerified(new Error('translated', { cause: refusal })), true);
  assert.equal(isEmailNotVerified(new Error('other', { cause: { code: 'NOT_FOUND' } })), false);
  assert.equal(isEmailNotVerified(undefined), false);
});
