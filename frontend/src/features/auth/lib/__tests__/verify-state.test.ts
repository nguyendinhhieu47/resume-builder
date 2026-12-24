import assert from 'node:assert/strict';
import test from 'node:test';

import type { AccountResult } from '../../../../lib/auth/account-result.ts';
import {
  afterVerifyFailure,
  clearVerifyMessages,
  confirmRefused,
  inputRefused,
  seeAccount,
  sendAnswered,
  startVerify,
  typedCode,
} from '../verify-state.ts';

const FIRST = '2026-12-25T10:01:00Z';
const SECOND = '2026-12-25T10:05:00Z';
const SENT = { ok: true, data: null } as const;
const refusal = (code: string, meta = {}): Extract<AccountResult, { ok: false }> => ({ ok: false, code, meta });
const SEND_FAILED = refusal('EMAIL_SEND_FAILED');

test('the field shows while a code is live; without one the page offers to send', () => {
  assert.equal(startVerify(FIRST, true).showsField, true);
  assert.equal(startVerify(null, true).showsField, false);
  assert.equal(startVerify(undefined, true).showsField, false);
});

test('the registration email that did not go out is said, unless a code is live after all', () => {
  assert.equal(startVerify(null, false).formError?.key, 'emailSendFailed');
  assert.equal(startVerify(null, true).formError, null);
  assert.equal(startVerify(FIRST, false).formError, null);
});

test('a failed resend takes the field away, whatever the account still says', () => {
  const failed = sendAnswered(clearVerifyMessages(startVerify(FIRST, true)), SEND_FAILED);
  assert.equal(failed.showsField, false);
  assert.equal(failed.formError?.key, 'emailSendFailed');

  // The render right after it still has the earlier code's time.
  assert.equal(seeAccount(failed, FIRST), failed);
  // Then the server is asked: no code. An answer from before, coming late, changes nothing.
  const asked = seeAccount(failed, null);
  assert.equal(asked.showsField, false);
  assert.equal(asked.formError?.key, 'emailSendFailed');
  assert.equal(seeAccount(asked, FIRST).showsField, false);
});

test('a time read while the send was still running belongs to the dropped code too', () => {
  const during = seeAccount(startVerify(FIRST, true), SECOND);
  const failed = sendAnswered(during, SEND_FAILED);
  assert.equal(seeAccount(failed, SECOND).showsField, false);
});

test('sending again after a failure brings the field back without the error', () => {
  const failed = seeAccount(sendAnswered(startVerify(FIRST, true), SEND_FAILED), null);
  const sent = sendAnswered(clearVerifyMessages(failed), SENT);
  assert.equal(sent.showsField, true);
  assert.equal(sent.formError, null);
  assert.equal(sent.isResent, false);
  assert.equal(seeAccount(sent, SECOND).showsField, true);
});

test('a code sent from another tab shows the field and ends the error about sending', () => {
  const failed = sendAnswered(startVerify(FIRST, true), SEND_FAILED);
  const seen = seeAccount(failed, SECOND);
  assert.equal(seen.showsField, true);
  assert.equal(seen.formError, null);
});

test('once shown, the field outlives its code', () => {
  const state = seeAccount(startVerify(FIRST, true), null);
  assert.equal(state.showsField, true);
});

test('a second code is announced as sent again; a refusal for the wait only shows the field', () => {
  assert.equal(sendAnswered(startVerify(FIRST, true), SENT).isResent, true);
  const waited = sendAnswered(startVerify(null, true), refusal('CODE_COOLDOWN', { retryAfterSeconds: 9 }));
  assert.deepEqual([waited.showsField, waited.formError, waited.isResent], [true, null, false]);
});

test('other failed sends keep the field: the code may still work', () => {
  for (const code of ['SERVICE_UNAVAILABLE', 'EMAIL_LIMIT', 'EMAIL_DAILY_LIMIT', 'RATE_LIMITED']) {
    const state = sendAnswered(startVerify(FIRST, true), refusal(code));
    assert.equal(state.showsField, true, code);
    assert.ok(state.formError, code);
  }
});

test('errors about the code belong to the field, all others to the form', () => {
  const start = startVerify(FIRST, true);
  const wrong = confirmRefused(start, refusal('CODE_INVALID', { attemptsLeft: 3 }));
  assert.deepEqual(wrong.codeError, { key: 'codeInvalidLeft', values: { attemptsLeft: 3 } });
  assert.equal(wrong.formError, null);
  assert.equal(typedCode(wrong).codeError, null);

  const down = confirmRefused(start, refusal('SERVICE_UNAVAILABLE'));
  assert.equal(down.codeError, null);
  assert.equal(down.formError?.key, 'serviceUnavailable');
  assert.equal(clearVerifyMessages(down).formError, null);
  assert.equal(inputRefused(start, 'codeRequired').codeError?.key, 'codeRequired');
});

test('what a failure leads to', () => {
  assert.equal(afterVerifyFailure('EMAIL_ALREADY_VERIFIED'), 'finish');
  assert.equal(afterVerifyFailure('CODE_INVALID'), 'fix-code');
  assert.equal(afterVerifyFailure('CODE_EXPIRED'), 'fix-code');
  assert.equal(afterVerifyFailure('CODE_ATTEMPTS_EXCEEDED'), 'fix-code');
  assert.equal(afterVerifyFailure('SERVICE_UNAVAILABLE'), 'stay');
  assert.equal(afterVerifyFailure('EMAIL_SEND_FAILED'), 'ask-again');
  assert.equal(afterVerifyFailure('UNAUTHORIZED'), 'ask-again');
});
