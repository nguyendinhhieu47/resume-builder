import assert from 'node:assert/strict';
import test from 'node:test';

import { checkPasswords, passwordRefused } from '../password-form.ts';

const refusal = (code: string) => ({ ok: false, code, meta: {} }) as const;

test('a new password needs 8 characters and fits in 72 bytes', () => {
  assert.deepEqual(checkPasswords({ current: 'old', next: 'eight888' }), {});
  assert.equal(checkPasswords({ current: 'old', next: 'seven77' }).next?.key, 'passwordTooShort');
  assert.equal(checkPasswords({ current: 'old', next: 'a'.repeat(72) }).next, undefined);
  assert.equal(checkPasswords({ current: 'old', next: 'a'.repeat(73) }).next?.key, 'passwordTooLong');
  // 25 characters of 3 bytes each.
  assert.equal(checkPasswords({ current: 'old', next: 'ệ'.repeat(25) }).next?.key, 'passwordTooLong');
});

test('nothing is assumed about the current password, only that it is there', () => {
  assert.deepEqual(checkPasswords({ current: 'x' }), {});
  assert.deepEqual(checkPasswords({ current: '' }), { current: { key: 'passwordRequired' } });
  assert.equal(checkPasswords({ current: 'x', next: '' }).next?.key, 'passwordRequired');
});

test('a refusal shows at the password it is about', () => {
  assert.equal(passwordRefused(refusal('CURRENT_PASSWORD_WRONG')).errors.current?.key, 'currentPasswordWrong');
  assert.equal(passwordRefused(refusal('PASSWORD_TOO_LONG')).errors.next?.key, 'passwordTooLong');
  assert.equal(passwordRefused(refusal('VALIDATION_ERROR')).errors.next?.key, 'passwordTooShort');
});

test('any other refusal shows under the form', () => {
  const limited = passwordRefused(refusal('RATE_LIMITED'));
  assert.deepEqual(limited.errors, {});
  assert.equal(limited.formError?.key, 'tooManyAttempts');
});

test('a form without a new password shows under the form what would be about one', () => {
  for (const [code, key] of [['VALIDATION_ERROR', 'checkInput'], ['PASSWORD_TOO_LONG', 'passwordTooLong']]) {
    assert.deepEqual(passwordRefused(refusal(code), { hasNew: false }), { errors: {}, formError: { key } });
  }
  assert.equal(passwordRefused(refusal('CURRENT_PASSWORD_WRONG'), { hasNew: false }).errors.current?.key, 'currentPasswordWrong');
});
