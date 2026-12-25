import assert from 'node:assert/strict';
import test from 'node:test';

import { failureReason, isSignedOut } from '../action-result.ts';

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
