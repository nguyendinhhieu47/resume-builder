import assert from 'node:assert/strict';
import test from 'node:test';

import type { AccountResult } from '../../../../lib/auth/account-result.ts';
import { createOneAtATime } from '../one-at-a-time.ts';

function setUp() {
  const shown: Array<string | null> = [];
  return { shown, run: createOneAtATime<'confirm' | 'send'>((kind) => shown.push(kind)) };
}

test('a second press while one runs does nothing, whatever its kind', async () => {
  const { shown, run } = setUp();
  let answer!: (result: AccountResult) => void;
  let calls = 0;
  const first = run('send', () => {
    calls++;
    return new Promise<AccountResult>((resolve) => (answer = resolve));
  });
  const again = async (): Promise<AccountResult> => {
    calls++;
    return { ok: true, data: null };
  };
  assert.equal(await run('send', again), null);
  assert.equal(await run('confirm', again), null);
  assert.deepEqual([calls, shown], [1, ['send']]);

  answer({ ok: true, data: null });
  assert.deepEqual(await first, { ok: true, data: null });
  assert.deepEqual(shown, ['send', null]);
  assert.deepEqual(await run('confirm', again), { ok: true, data: null });
  assert.deepEqual([calls, shown], [2, ['send', null, 'confirm', null]]);
});

test('a network failure is an answer, and frees the next press', async () => {
  const { shown, run } = setUp();
  const lost = await run('confirm', () => Promise.reject(new TypeError('Failed to fetch')));
  assert.deepEqual(lost, { ok: false, code: 'SERVICE_UNAVAILABLE', meta: {} });
  assert.deepEqual(shown, ['confirm', null]);
  assert.notEqual(await run('confirm', async () => ({ ok: true, data: null })), null);
});
