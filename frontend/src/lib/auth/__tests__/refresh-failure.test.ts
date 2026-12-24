import assert from 'node:assert/strict';
import test from 'node:test';

import { clientRefreshOutcome, isConcurrentRefreshFailure, refreshFailureOutcome, CONCURRENT_REFRESH_CODE } from '../refresh-failure.ts';

test('INVALID_TOKEN is a concurrent-refresh race that must keep the session', () => {
  assert.equal(isConcurrentRefreshFailure('INVALID_TOKEN'), true);
});

test('TOKEN_REUSED and other failures are real session failures', () => {
  for (const code of ['SESSION_EXPIRED', 'TOKEN_REUSED', 'MISSING_TOKEN', 'USER_NOT_FOUND', undefined, null, 401]) {
    assert.equal(isConcurrentRefreshFailure(code), false, String(code));
  }
});

test('a backend fault keeps the session, a refusal ends it', () => {
  for (const status of [500, 502, 503]) assert.equal(refreshFailureOutcome(status, 'INTERNAL'), 'unavailable');
  for (const status of [400, 401, 403]) assert.equal(refreshFailureOutcome(status, 'SESSION_EXPIRED'), 'expired');
});

test('rate limiting and the concurrent-refresh race are as before', () => {
  assert.equal(refreshFailureOutcome(429, undefined), 'rate-limited');
  assert.equal(refreshFailureOutcome(401, CONCURRENT_REFRESH_CODE), 'concurrent');
});

test('the browser signs out only when the refresh is refused', () => {
  assert.equal(clientRefreshOutcome(200, undefined), 'refreshed');
  assert.equal(clientRefreshOutcome(401, CONCURRENT_REFRESH_CODE), 'refreshed');
  for (const status of [400, 401, 403]) assert.equal(clientRefreshOutcome(status, 'REFRESH_EXPIRED'), 'refused');
  for (const status of [429, 500, 502, 503, 504]) assert.equal(clientRefreshOutcome(status, undefined), 'unavailable');
});
