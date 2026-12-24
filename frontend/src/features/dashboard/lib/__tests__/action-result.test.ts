import assert from 'node:assert/strict';
import test from 'node:test';

import { failureReason, isSignedOut, isStored } from '../action-result.ts';
import { makeDoc } from './make-doc.ts';

const active = [makeDoc('a', { title: 'New name' })];

test('an action held when the stored list shows it', () => {
  assert.equal(isStored({ type: 'trash', id: 'b' }, active), true);
  assert.equal(isStored({ type: 'trash', id: 'a' }, active), false);
  assert.equal(isStored({ type: 'restore', id: 'a' }, active), true);
  assert.equal(isStored({ type: 'restore', id: 'b' }, active), false);
  assert.equal(isStored({ type: 'rename', id: 'a', title: 'New name' }, active), true);
  assert.equal(isStored({ type: 'rename', id: 'a', title: 'Other' }, active), false);
  assert.equal(isStored({ type: 'rename', id: 'b', title: 'Other' }, active), false);
  assert.equal(isStored({ type: 'share', id: 'a', isPublic: false }, active), true);
  assert.equal(isStored({ type: 'share', id: 'a', isPublic: true }, active), false);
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
