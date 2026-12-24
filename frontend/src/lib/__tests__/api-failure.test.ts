import assert from 'node:assert/strict';
import test from 'node:test';

import { isGuestFull, isSignedOut } from '../api-failure.ts';

test('only a 401 is a sign-out; an outage of the sign-in service is not', () => {
  assert.equal(isSignedOut({ status: 401, code: 'UNAUTHORIZED' }), true);
  assert.equal(isSignedOut({ status: 503, code: 'AUTH_UNAVAILABLE' }), false);
  assert.equal(isSignedOut(new TypeError('Failed to fetch')), false);
  assert.equal(isSignedOut(null), false);
});

test('a full guest account is told from the other refusals', () => {
  assert.equal(isGuestFull({ status: 403, code: 'GUEST_QUOTA_EXCEEDED' }), true);
  assert.equal(isGuestFull({ status: 403, code: 'GUEST_PUBLIC_SHARE_FORBIDDEN' }), false);
  assert.equal(isGuestFull(undefined), false);
});
