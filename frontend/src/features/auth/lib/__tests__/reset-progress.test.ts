import assert from 'node:assert/strict';
import test from 'node:test';

import { codeSent, parseProgress, startWithEmail, EMPTY_PROGRESS } from '../reset-progress.ts';

const NOW = 1_800_000_000_000;
const MINUTE = 60_000;

test('nothing or nonsense stored starts at the first step', () => {
  for (const raw of [null, '', '{', '[]', '7', 'null', '{"email":5,"sentAt":"x"}']) {
    assert.deepEqual(parseProgress(raw, NOW), EMPTY_PROGRESS, String(raw));
  }
});

test('the second step survives a reload while the code can still work', () => {
  const sent = codeSent('an@example.com', NOW);
  const raw = JSON.stringify(sent);
  assert.deepEqual(parseProgress(raw, NOW + 29 * MINUTE), sent);
  // The code is dead by now: ask for a new one, with the address kept.
  assert.deepEqual(parseProgress(raw, NOW + 31 * MINUTE), { email: 'an@example.com', sentAt: null });
});

test('coming from the sign-in form', () => {
  const sent = codeSent('an@example.com', NOW);
  assert.deepEqual(startWithEmail(EMPTY_PROGRESS, 'an@example.com'), { email: 'an@example.com', sentAt: null });
  // Back for the same address, or with nothing typed: the code on its way is still good.
  assert.deepEqual(startWithEmail(sent, ' AN@example.com '), sent);
  assert.deepEqual(startWithEmail(sent, ''), sent);
  assert.deepEqual(startWithEmail(sent, 'binh@example.com'), { email: 'binh@example.com', sentAt: null });
});
