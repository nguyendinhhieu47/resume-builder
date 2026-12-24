import assert from 'node:assert/strict';
import test from 'node:test';

import type { AccountResult } from '../account-result.ts';
import { runWithFreshSession } from '../fresh-session.ts';
import type { ClientRefreshOutcome } from '../refresh-failure.ts';

const ok: AccountResult<string> = { ok: true, data: 'saved' };
const refused = (code: string): AccountResult<string> => ({ ok: false, code, meta: {} });

function setup(results: AccountResult<string>[], outcome: ClientRefreshOutcome = 'refreshed') {
  const calls: string[] = [];
  const run = runWithFreshSession(
    async () => {
      calls.push('action');
      return results.shift()!;
    },
    async () => {
      calls.push('refresh');
      return outcome;
    }
  );
  return { calls, run };
}

test('a good session runs the action once', async () => {
  const { calls, run } = setup([ok]);
  assert.deepEqual(await run, ok);
  assert.deepEqual(calls, ['action']);
});

test('an expired access token is refreshed and the action retried', async () => {
  const { calls, run } = setup([refused('UNAUTHORIZED'), ok]);
  assert.deepEqual(await run, ok);
  assert.deepEqual(calls, ['action', 'refresh', 'action']);
});

test('it retries exactly once, even when still refused', async () => {
  const { calls, run } = setup([refused('UNAUTHORIZED'), refused('UNAUTHORIZED'), ok]);
  assert.deepEqual(await run, refused('UNAUTHORIZED'));
  assert.deepEqual(calls, ['action', 'refresh', 'action']);
});

test('other errors are returned as they are', async () => {
  for (const code of ['CODE_INVALID', 'SESSION_INVALID', 'SERVICE_UNAVAILABLE']) {
    const { calls, run } = setup([refused(code), ok]);
    assert.deepEqual(await run, refused(code));
    assert.deepEqual(calls, ['action']);
  }
});

test('a refused refresh ends with UNAUTHORIZED, an outage does not', async () => {
  const ended = setup([refused('UNAUTHORIZED'), ok], 'refused');
  assert.deepEqual(await ended.run, refused('UNAUTHORIZED'));
  assert.deepEqual(ended.calls, ['action', 'refresh']);

  const outage = setup([refused('UNAUTHORIZED'), ok], 'unavailable');
  assert.deepEqual(await outage.run, refused('SERVICE_UNAVAILABLE'));
  assert.deepEqual(outage.calls, ['action', 'refresh']);
});
