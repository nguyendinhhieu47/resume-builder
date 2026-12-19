import assert from 'node:assert/strict';
import test from 'node:test';

import { RETRY_DELAYS_MS, shouldRetry } from '../retry-policy.ts';

const base = { method: 'GET', networkError: false, hasIdempotencyKey: false, attempt: 0 };

test('RETRY_DELAYS_MS is [500, 1500]', () => {
  assert.deepEqual([...RETRY_DELAYS_MS], [500, 1500]);
});

const cases: Array<[string, Parameters<typeof shouldRetry>[0], boolean]> = [
  ['GET 503 attempt 0', { ...base, status: 503 }, true],
  ['GET 502 attempt 1', { ...base, status: 502, attempt: 1 }, true],
  ['GET 504 attempt 0', { ...base, status: 504 }, true],
  ['GET 503 attempt 2 (exhausted)', { ...base, status: 503, attempt: 2 }, false],
  ['POST 503 without key', { ...base, method: 'POST', status: 503 }, false],
  ['POST 503 with key', { ...base, method: 'POST', status: 503, hasIdempotencyKey: true }, true],
  ['GET 404', { ...base, status: 404 }, false],
  ['GET 401', { ...base, status: 401 }, false],
  ['GET 500', { ...base, status: 500 }, false],
  ['GET network error', { ...base, networkError: true }, true],
  ['POST network error without key', { ...base, method: 'POST', networkError: true }, false],
  ['lowercase head 503', { ...base, method: 'head', status: 503 }, true],
];

for (const [name, input, want] of cases) {
  test(`shouldRetry: ${name} -> ${want}`, () => {
    assert.equal(shouldRetry(input), want);
  });
}
