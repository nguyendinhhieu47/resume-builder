import assert from 'node:assert/strict';
import test from 'node:test';

import type { AccountResult } from '../../../../lib/auth/account-result.ts';
import {
  askedAgain,
  calledOff,
  checkRequest,
  codeRefused,
  confirmRefused,
  leftBehind,
  otherAddress,
  requestAnswered,
  seeAccount,
  startEmailChange,
  typed,
  type EmailAccount,
  type EmailChangeState,
} from '../email-change.ts';

const FIRST = '2026-12-25T10:01:00Z';
const SECOND = '2026-12-25T10:05:00Z';
const OLD: EmailAccount = { email: 'old@example.com', pendingEmail: null, pendingEmailResendAvailableAt: null };
const waiting = (pendingEmail: string, at = FIRST): EmailAccount => ({
  ...OLD,
  pendingEmail,
  pendingEmailResendAvailableAt: at,
});
const refusal = (code: string, meta = {}): Extract<AccountResult, { ok: false }> => ({ ok: false, code, meta });
const messages = ({ errors, formError, isResent }: EmailChangeState) => ({ errors, formError, isResent });
const NONE = { errors: {}, formError: null, isResent: false };

const filled = typed(typed(startEmailChange(OLD), 'address', 'new@example.com'), 'password', 'secret99');

test('starts with the address, or with the code when a change is waiting for one', () => {
  assert.equal(startEmailChange(OLD).step, 'address');
  const resumed = startEmailChange(waiting('new@example.com'));
  assert.equal(resumed.step, 'code');
  assert.equal(resumed.address, 'new@example.com');
});

test('the address and the password are checked before the server is asked', () => {
  assert.deepEqual(checkRequest(filled).errors, {});
  const empty = checkRequest(startEmailChange(OLD));
  assert.equal(empty.errors.address?.key, 'emailRequired');
  assert.equal(empty.errors.password?.key, 'passwordRequired');
  assert.equal(checkRequest(typed(filled, 'address', 'new@')).errors.address?.key, 'emailInvalid');
  assert.equal(checkRequest(typed(filled, 'address', ' new@example.com ')).address, 'new@example.com');
});

test('typing takes away the error of that field only', () => {
  const bad = checkRequest(startEmailChange(OLD));
  const next = typed(bad, 'address', 'n');
  assert.equal(next.errors.address, undefined);
  assert.equal(next.errors.password?.key, 'passwordRequired');
});

test('a sent code moves on, to the address as the server stored it, and forgets the password', () => {
  const sent = requestAnswered(filled, { ok: true, data: waiting('new@example.com') });
  assert.equal(sent.step, 'code');
  assert.equal(sent.address, 'new@example.com');
  assert.equal(sent.password, '');
  // The account that says so too changes nothing.
  assert.equal(seeAccount(sent, waiting('new@example.com')), sent);
});

test('refusals of a request show where they belong and keep what was typed', () => {
  for (const [code, field, key] of [
    ['CURRENT_PASSWORD_WRONG', 'password', 'currentPasswordWrong'],
    ['EMAIL_TAKEN', 'address', 'emailTaken'],
    ['EMAIL_UNCHANGED', 'address', 'emailUnchanged'],
    ['VALIDATION_ERROR', 'address', 'emailInvalid'],
  ] as const) {
    const refused = requestAnswered(filled, refusal(code));
    assert.equal(refused.errors[field]?.key, key);
    assert.equal(refused.step, 'address');
    assert.equal(refused.address, 'new@example.com');
    assert.equal(refused.password, 'secret99');
  }
  assert.equal(requestAnswered(filled, refusal('EMAIL_LIMIT')).formError?.key, 'emailLimit');
});

test('a wait after a cancelled change is no error: the countdown says it', () => {
  const refused = requestAnswered(checkRequest(filled), refusal('CODE_COOLDOWN', { retryAfterSeconds: 42 }));
  assert.deepEqual(messages(refused), NONE);
  assert.equal(refused.step, 'address');
  assert.equal(refused.password, 'secret99');
});

test('a mail that could not be sent keeps the address but not the password', () => {
  const failed = requestAnswered(filled, refusal('EMAIL_SEND_FAILED'));
  assert.equal(failed.step, 'address');
  assert.equal(failed.address, 'new@example.com');
  assert.equal(failed.password, '');
  assert.equal(failed.formError?.key, 'emailSendFailed');
});

test('a failed resend goes back to the address, and the account still naming it does not undo that', () => {
  const shown = startEmailChange(waiting('new@example.com'));
  const failed = askedAgain(shown, refusal('EMAIL_SEND_FAILED'));
  assert.equal(failed.step, 'address');
  assert.equal(failed.address, 'new@example.com');
  assert.equal(failed.formError?.key, 'emailSendFailed');
  assert.equal(seeAccount(failed, waiting('new@example.com')), failed);
  const read = seeAccount(failed, OLD);
  assert.equal(read.step, 'address');
  assert.equal(read.formError?.key, 'emailSendFailed');
});

test('a resend says so and starts an empty code, also after the new time has been read', () => {
  const shown = typed(startEmailChange(waiting('new@example.com')), 'code', '111111');
  const sent = askedAgain(shown, { ok: true, data: null });
  assert.equal(sent.isResent, true);
  assert.equal(sent.code, '');
  assert.equal(seeAccount(sent, waiting('new@example.com', SECOND)).isResent, true);
});

test('a resend refused only because of the wait is no error', () => {
  const shown = startEmailChange(waiting('new@example.com'));
  assert.deepEqual(messages(askedAgain(shown, refusal('CODE_COOLDOWN', { retryAfterSeconds: 9 }))), NONE);
});

test('no mail left today: the earlier code still works, and what was typed stays', () => {
  const daily = refusal('EMAIL_DAILY_LIMIT', { retryAfterSeconds: 7200 });
  const formError = { key: 'emailDailyLimitHours', values: { hours: 2 } };
  const resend = askedAgain(startEmailChange(waiting('new@example.com')), daily);
  assert.equal(resend.step, 'code');
  assert.deepEqual(resend.formError, formError);
  const request = requestAnswered(filled, daily);
  assert.equal(request.step, 'address');
  assert.equal(request.password, 'secret99');
  assert.deepEqual(request.formError, formError);
});

test('a resend when nothing is waiting any more, or the address is taken, asks for an address', () => {
  const shown = startEmailChange(waiting('new@example.com'));
  const gone = askedAgain(shown, refusal('CODE_EXPIRED'));
  assert.equal(gone.step, 'address');
  assert.equal(gone.formError?.key, 'codeExpired');
  const taken = askedAgain(shown, refusal('EMAIL_TAKEN'));
  assert.equal(taken.step, 'address');
  assert.equal(taken.errors.address?.key, 'emailTaken');
  assert.equal(askedAgain(shown, refusal('EMAIL_LIMIT')).step, 'code');
});

test('a wrong code stays at the code, with the attempts left', () => {
  const shown = startEmailChange(waiting('new@example.com'));
  assert.equal(codeRefused(shown, 'codeIncomplete').errors.code?.key, 'codeIncomplete');
  const wrong = confirmRefused(shown, refusal('CODE_INVALID', { attemptsLeft: 3 }));
  assert.equal(wrong.step, 'code');
  assert.deepEqual(wrong.errors.code, { key: 'codeInvalidLeft', values: { attemptsLeft: 3 } });
  const spent = confirmRefused(shown, refusal('CODE_ATTEMPTS_EXCEEDED'));
  assert.equal(spent.step, 'code');
  assert.equal(spent.errors.code?.key, 'codeAttemptsExceeded');
});

test('a code that no longer works, or an address taken meanwhile, asks for an address', () => {
  const shown = startEmailChange(waiting('new@example.com'));
  const expired = confirmRefused(shown, refusal('CODE_EXPIRED'));
  assert.equal(expired.step, 'address');
  assert.equal(expired.address, 'new@example.com');
  assert.equal(expired.formError?.key, 'codeExpired');
  const taken = confirmRefused(shown, refusal('EMAIL_TAKEN'));
  assert.equal(taken.step, 'address');
  assert.equal(taken.errors.address?.key, 'emailTaken');
  assert.equal(confirmRefused(shown, refusal('SERVICE_UNAVAILABLE')).formError?.key, 'serviceUnavailable');
});

test('a change that ends elsewhere does not take the code field away under the person', () => {
  const shown = typed(startEmailChange(waiting('new@example.com')), 'code', '12');
  const ended = seeAccount(shown, OLD);
  assert.equal(ended.step, 'code');
  assert.equal(ended.code, '12');
});

test('a code sent from another tab shows its field', () => {
  assert.equal(seeAccount(filled, waiting('other@example.com')).step, 'code');
  assert.equal(seeAccount(filled, waiting('other@example.com')).address, 'other@example.com');
  assert.equal(seeAccount(filled, OLD), filled);
});

test('choosing another address keeps the last one to correct, and stays although a code is live', () => {
  const account = waiting('nwe@example.com');
  const back = otherAddress(typed(startEmailChange(account), 'code', '12'));
  assert.equal(back.step, 'address');
  assert.equal(back.address, 'nwe@example.com');
  assert.equal(back.code, '');
  assert.equal(seeAccount(back, account), back);
});

test('leaving the dialog drops secrets and messages but not where the change stands', () => {
  const failed = requestAnswered(typed(filled, 'address', 'taken@example.com'), refusal('EMAIL_TAKEN'));
  const left = leftBehind(failed, OLD);
  assert.deepEqual(messages(left), NONE);
  assert.equal(left.password, '');
  assert.equal(left.address, 'taken@example.com');

  // Left at the address with a change waiting: "Enter code" must lead to the code.
  const account = waiting('new@example.com');
  const resumed = leftBehind(typed(otherAddress(startEmailChange(account)), 'address', 'x'), account);
  assert.equal(resumed.step, 'code');
  assert.equal(resumed.address, 'new@example.com');
});

test('a change called off leaves nothing, even while the account still names it', () => {
  const account = waiting('new@example.com');
  const off = calledOff(startEmailChange(account));
  assert.equal(off.address, '');
  assert.equal(seeAccount(off, account).step, 'address');
  assert.equal(seeAccount(off, OLD).step, 'address');
});

test('a change that has been made, here or in another tab, leaves nothing of it', () => {
  const moved = { ...OLD, email: 'new@example.com' };
  const shown = typed(startEmailChange(waiting('new@example.com')), 'code', '12');
  const fresh = seeAccount(shown, moved);
  assert.deepEqual(fresh, startEmailChange(moved));
  assert.equal(seeAccount(fresh, moved), fresh);
  // Typing the current address is a mistake to answer, not a change that was made.
  const own = typed(startEmailChange(OLD), 'address', 'old@example.com');
  assert.equal(seeAccount(own, OLD), own);
});
