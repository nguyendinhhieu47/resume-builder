import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { SUPPORTED_LOCALES } from '../../../i18n/locales.ts';
import { accountErrorKey, accountErrorMessage } from '../account-errors.ts';

/** Every code the account endpoints answer with (backend identity, document publish and middleware). */
const BACKEND_CODES = [
  'UNAUTHORIZED', 'SESSION_INVALID', 'REGISTRATION_REQUIRED', 'INVALID_JSON', 'PAYLOAD_TOO_LARGE',
  'VALIDATION_ERROR', 'AUTH_CHECK_FAILED', 'RATE_LIMITED', 'USER_NOT_FOUND',
  'EMAIL_ALREADY_VERIFIED', 'EMAIL_NOT_VERIFIED', 'EMAIL_LIMIT', 'EMAIL_DAILY_LIMIT', 'EMAIL_NOT_CONFIGURED',
  'EMAIL_SEND_FAILED',
  'EMAIL_TAKEN', 'EMAIL_UNCHANGED',
  'CODE_COOLDOWN', 'CODE_INVALID', 'CODE_EXPIRED', 'CODE_ATTEMPTS_EXCEEDED', 'CODE_ERROR', 'RESET_CODE_INVALID',
  'RESET_LINK_INVALID',
  'PASSWORD_TOO_LONG', 'CURRENT_PASSWORD_WRONG', 'HASH_ERROR',
  'USERNAME_INVALID', 'USERNAME_RESERVED', 'USERNAME_TAKEN', 'USERNAME_CHANGE_LIMIT', 'USERNAME_CHANGED',
  'USERNAME_ERROR',
];

/** Backend faults: nothing a person could act on, so the general message is right. */
const GENERAL = new Set([
  'INVALID_JSON', 'PAYLOAD_TOO_LARGE', 'AUTH_CHECK_FAILED', 'CODE_ERROR', 'HASH_ERROR', 'USERNAME_ERROR',
  // Read by the public page, which moves to the new address instead of showing it.
  'USERNAME_CHANGED',
]);

function authMessages(locale: string): Record<string, unknown> {
  const file = path.resolve(import.meta.dirname, `../../../i18n/messages/${locale}/workspace.json`);
  return (JSON.parse(fs.readFileSync(file, 'utf8')) as { auth: Record<string, unknown> }).auth;
}

test('every backend code has its own message, in all six locales', () => {
  for (const code of BACKEND_CODES) {
    const key = accountErrorKey(code);
    assert.equal(key === 'accountErrorGeneral', GENERAL.has(code), `${code} -> ${key}`);
    for (const locale of SUPPORTED_LOCALES) {
      assert.equal(typeof authMessages(locale)[key], 'string', `${locale}: workspace.auth.${key} (${code})`);
    }
  }
});

test('an unknown code gets the general message', () => {
  for (const code of ['DB_GET_USER', 'SOMETHING_NEW', '', 'toString', 'constructor']) {
    assert.equal(accountErrorKey(code), 'accountErrorGeneral', code);
  }
});

test('accountErrorMessage uses the numbers the server sent, and does without when they are missing', () => {
  assert.deepEqual(accountErrorMessage('CODE_INVALID', { attemptsLeft: 2 }), {
    key: 'codeInvalidLeft',
    values: { attemptsLeft: 2 },
  });
  assert.deepEqual(accountErrorMessage('CODE_INVALID', { attemptsLeft: 0 }), { key: 'codeAttemptsExceeded' });
  assert.deepEqual(accountErrorMessage('CODE_INVALID'), { key: 'codeInvalid' });
  assert.deepEqual(accountErrorMessage('CODE_COOLDOWN', { retryAfterSeconds: 42 }), {
    key: 'codeCooldownSeconds',
    values: { seconds: 42 },
  });
  assert.deepEqual(accountErrorMessage('CODE_COOLDOWN'), { key: 'codeCooldown' });
  const daily = (retryAfterSeconds: number) => accountErrorMessage('EMAIL_DAILY_LIMIT', { retryAfterSeconds });
  assert.deepEqual(daily(1), { key: 'emailDailyLimitHours', values: { hours: 1 } });
  assert.deepEqual(daily(3600), { key: 'emailDailyLimitHours', values: { hours: 1 } });
  assert.deepEqual(daily(3601), { key: 'emailDailyLimitHours', values: { hours: 2 } });
  assert.deepEqual(accountErrorMessage('EMAIL_DAILY_LIMIT'), { key: 'emailDailyLimit' });
  for (const locale of SUPPORTED_LOCALES) {
    for (const key of ['codeInvalidLeft', 'codeCooldownSeconds', 'emailDailyLimitHours']) {
      assert.equal(typeof authMessages(locale)[key], 'string', `${locale}: ${key}`);
    }
  }
});
