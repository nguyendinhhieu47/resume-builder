import assert from 'node:assert/strict';
import test from 'node:test';

import { isConcurrentRefreshFailure } from '../refresh-failure.ts';

test('INVALID_TOKEN is a concurrent-refresh race that must keep the session', () => {
  assert.equal(isConcurrentRefreshFailure('INVALID_TOKEN'), true);
});

test('TOKEN_REUSED and other failures are real session failures', () => {
  for (const code of ['SESSION_EXPIRED', 'TOKEN_REUSED', 'MISSING_TOKEN', 'USER_NOT_FOUND', undefined, null, 401]) {
    assert.equal(isConcurrentRefreshFailure(code), false, String(code));
  }
});
