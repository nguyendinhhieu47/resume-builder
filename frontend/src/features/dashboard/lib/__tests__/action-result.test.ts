import assert from 'node:assert/strict';
import test from 'node:test';

import { failureReason, isSignedOut, isStored } from '../action-result.ts';
import { makeDoc } from './make-doc.ts';

const active = [makeDoc('a', { title: 'New name' })];

test('a change held when the stored list shows it', () => {
  assert.equal(isStored({ type: 'trash' }, 'b', active), true);
  assert.equal(isStored({ type: 'trash' }, 'a', active), false);
  assert.equal(isStored({ type: 'restore' }, 'a', active), true);
  assert.equal(isStored({ type: 'restore' }, 'b', active), false);
  assert.equal(isStored({ type: 'rename', title: 'New name' }, 'a', active), true);
  assert.equal(isStored({ type: 'rename', title: 'Other' }, 'a', active), false);
  assert.equal(isStored({ type: 'rename', title: 'Other' }, 'b', active), false);
  assert.equal(isStored({ type: 'share', isPublic: false }, 'a', active), true);
  assert.equal(isStored({ type: 'share', isPublic: true }, 'a', active), false);
});

test('a password change says nothing about public or private: the document being there is enough', () => {
  const open = [makeDoc('a', { isPublic: true })];
  assert.equal(isStored({ type: 'share', sharePassword: 'x' }, 'a', open), true);
  assert.equal(isStored({ type: 'share', sharePassword: '' }, 'a', active), true);
  assert.equal(isStored({ type: 'share', sharePassword: 'x' }, 'b', open), false);
});

test('a copy is stored under its own id', () => {
  assert.equal(isStored({ type: 'duplicate' }, 'original', active, makeDoc('a')), true);
  assert.equal(isStored({ type: 'duplicate' }, 'original', active, makeDoc('c')), false);
  assert.equal(isStored({ type: 'duplicate' }, 'a', active, null), false);
});

test('only a 401 is a sign-out; an outage of the sign-in service is not', () => {
  assert.equal(isSignedOut({ status: 401, code: 'UNAUTHORIZED' }), true);
  assert.equal(isSignedOut({ status: 503, code: 'AUTH_UNAVAILABLE' }), false);
  assert.equal(isSignedOut(new Error('offline')), false);
  assert.equal(isSignedOut(null), false);
});

test('what a guest cannot do without an account gets its own reason', () => {
  assert.equal(failureReason({ status: 403, code: 'GUEST_PUBLIC_SHARE_FORBIDDEN' }), 'guest-share');
  assert.equal(failureReason({ status: 403, code: 'GUEST_QUOTA_EXCEEDED' }), 'guest-full');
  assert.equal(failureReason({ status: 403, code: 'FORBIDDEN' }), 'other');
  assert.equal(failureReason({ status: 503, code: 'AUTH_UNAVAILABLE' }), 'other');
  assert.equal(failureReason(undefined), 'other');
});
