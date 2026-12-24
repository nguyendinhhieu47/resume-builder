import assert from 'node:assert/strict';
import test from 'node:test';

import { createFailure } from '../create-failure.ts';

test('tells an ended session and a full guest account from the rest', () => {
  assert.equal(createFailure({ status: 401 }), 'signed-out');
  assert.equal(createFailure({ status: 403, code: 'GUEST_QUOTA_EXCEEDED' }), 'guest-full');
  // An outage of the sign-in service must not send anyone to the login page.
  assert.equal(createFailure({ status: 503 }), 'other');
  assert.equal(createFailure(new TypeError('Failed to fetch')), 'other');
  assert.equal(createFailure(undefined), 'other');
});
