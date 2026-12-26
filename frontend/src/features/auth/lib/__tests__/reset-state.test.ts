import assert from 'node:assert/strict';
import test from 'node:test';

import {
  forgotRefused,
  inputChecked,
  RESET_START,
  resendAnswered,
  resetAnswered,
  resetFocus,
  sessionAfterReset,
  typedInto,
} from '../reset-state.ts';

const refusal = (code: string) => ({ ok: false, code, meta: {} }) as const;

test('the first step: a bad address belongs to the field, the rest to the form', () => {
  assert.deepEqual(forgotRefused(refusal('VALIDATION_ERROR')), { errors: { email: 'emailInvalid' }, formError: null });
  const down = forgotRefused(refusal('EMAIL_NOT_CONFIGURED'));
  assert.deepEqual(down.errors, {});
  assert.equal(down.formError?.key, 'emailNotConfigured');
});

test('what is missing is said at the first field that needs it', () => {
  const both = inputChecked({ code: 'codeRequired', password: 'passwordTooShort' });
  assert.equal(resetFocus(both), 'code');
  assert.equal(resetFocus(inputChecked({ password: 'passwordTooShort' })), 'password');
  assert.equal(resetFocus(RESET_START), null);
});

test('a refused code and a password that is too long go to their fields', () => {
  const refused = resetAnswered(refusal('RESET_CODE_INVALID'));
  assert.deepEqual([refused.isCodeRefused, refused.formError, resetFocus(refused)], [true, null, 'code']);
  const long = resetAnswered(refusal('PASSWORD_TOO_LONG'));
  assert.deepEqual([long.errors, long.formError, resetFocus(long)], [{ password: 'passwordTooLong' }, null, 'password']);
});

test('a link that no longer works leaves nothing to correct', () => {
  const state = resetAnswered(refusal('RESET_LINK_INVALID'));
  assert.deepEqual(state, { ...RESET_START, isLinkRefused: true });
  assert.equal(resetFocus(state), null);
});

test('any other refusal is said by the form, and the person can try again', () => {
  const state = resetAnswered(refusal('SERVICE_UNAVAILABLE'));
  assert.equal(state.formError?.key, 'serviceUnavailable');
  assert.equal(state.isDone, false);
  assert.equal(resetFocus(state), null);
});

test('a finished reset stays busy until the sign-in page is there', () => {
  assert.deepEqual(resetAnswered({ ok: true, data: null }), { ...RESET_START, isDone: true });
});

test('asking for another code', () => {
  assert.deepEqual(resendAnswered({ ok: true, data: null }), { ...RESET_START, isResent: true });
  const failed = resendAnswered(refusal('RATE_LIMITED'));
  assert.equal(failed.isResent, false);
  assert.equal(failed.formError?.key, 'tooManyAttempts');
});

test('typing ends the error of that field only', () => {
  const both = { ...inputChecked({ code: 'codeIncomplete', password: 'passwordTooShort' }), isCodeRefused: true };
  const code = typedInto(both, 'code');
  assert.deepEqual([code.errors.code, code.errors.password, code.isCodeRefused], [undefined, 'passwordTooShort', false]);
  const password = typedInto(both, 'password');
  assert.deepEqual([password.errors.code, password.errors.password, password.isCodeRefused], ['codeIncomplete', undefined, true]);
});

test('after a reset only a known guest keeps the session', () => {
  const guest = sessionAfterReset({ isAnonymous: true }, true);
  assert.deepEqual(guest, { clearsCookies: false, signedOut: false });
  assert.deepEqual(sessionAfterReset({ isAnonymous: false }, true), { clearsCookies: true, signedOut: true });
  // Older cookies do not say; that is no guest.
  assert.deepEqual(sessionAfterReset({}, false), { clearsCookies: true, signedOut: true });
  // Nobody known, but a token: it may be the account's.
  assert.deepEqual(sessionAfterReset(null, true), { clearsCookies: true, signedOut: true });
  // Nobody signed in: what a visitor has written in this browser stays.
  assert.deepEqual(sessionAfterReset(null, false), { clearsCookies: true, signedOut: false });
});
