import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { z } from 'zod';

import { readAccountAnswer } from '../account-answer.ts';
import { accountErrorMessage } from '../account-errors.ts';

const schema = z.object({ id: z.string(), emailVerified: z.boolean() });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

test('a good answer is read, one without a schema is not', async () => {
  const user = { id: 'a', emailVerified: true };
  assert.deepEqual(await readAccountAnswer(json(user), '/x', schema), { ok: true, data: user });
  assert.deepEqual(await readAccountAnswer(new Response(null, { status: 204 }), '/x'), { ok: true, data: null });
});

test('a refusal keeps its code and what is left', async () => {
  assert.deepEqual(await readAccountAnswer(json({ code: 'CODE_INVALID', attemptsLeft: 2 }, 422), '/x', schema), {
    ok: false,
    code: 'CODE_INVALID',
    meta: { attemptsLeft: 2, retryAfterSeconds: undefined },
  });
  const proxy = await readAccountAnswer(new Response('<html>', { status: 502 }), '/x', schema);
  assert.equal(!proxy.ok && proxy.code, 'UNKNOWN_ERROR');
});

test('a 2xx answer we cannot read is not an outage; the log names it without its content', async () => {
  const log = mock.method(console, 'error', () => {});
  try {
    for (const res of [json({ id: 'an@example.com', emailVerified: 'an@example.com' }), new Response('an@example.com')]) {
      const result = await readAccountAnswer(res, '/auth/email/verification/confirm', schema);
      assert.ok(!result.ok);
      assert.equal(accountErrorMessage(result.code, result.meta).key, 'accountErrorGeneral');
    }
    assert.equal(log.mock.callCount(), 2);
    const lines = log.mock.calls.map((call) => call.arguments.map(String).join(' '));
    assert.match(lines[0], /\/auth\/email\/verification\/confirm.*emailVerified/);
    assert.doesNotMatch(lines.join('\n'), /an@example/);
  } finally {
    log.mock.restore();
  }
});

test('a connection lost halfway through the body is an outage', async () => {
  const body = new ReadableStream({ start: (controller) => controller.error(new TypeError('terminated')) });
  await assert.rejects(readAccountAnswer(new Response(body), '/x', schema), TypeError);
});
