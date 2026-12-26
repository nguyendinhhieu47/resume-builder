/**
 * @file account-errors.ts
 * @description Which message says what an account error code means. Every key is in
 * `workspace.auth`; the components only translate it.
 */

import { SERVICE_UNAVAILABLE, type AccountErrorMeta } from './account-result.ts';

const KEYS = new Map<string, string>([
  ['UNAUTHORIZED', 'sessionEnded'],
  ['SESSION_INVALID', 'sessionEnded'],
  ['USER_NOT_FOUND', 'sessionEnded'],
  ['REGISTRATION_REQUIRED', 'registrationRequired'],
  ['VALIDATION_ERROR', 'checkInput'],
  ['RATE_LIMITED', 'tooManyAttempts'],
  [SERVICE_UNAVAILABLE, 'serviceUnavailable'],

  ['EMAIL_ALREADY_VERIFIED', 'emailAlreadyVerified'],
  ['EMAIL_NOT_VERIFIED', 'emailNotVerified'],
  ['EMAIL_LIMIT', 'emailLimit'],
  ['EMAIL_DAILY_LIMIT', 'emailDailyLimit'],
  ['EMAIL_NOT_CONFIGURED', 'emailNotConfigured'],
  ['EMAIL_SEND_FAILED', 'emailSendFailed'],
  ['EMAIL_TAKEN', 'emailTaken'],
  ['EMAIL_UNCHANGED', 'emailUnchanged'],

  ['CODE_COOLDOWN', 'codeCooldown'],
  ['CODE_INVALID', 'codeInvalid'],
  ['CODE_EXPIRED', 'codeExpired'],
  ['CODE_ATTEMPTS_EXCEEDED', 'codeAttemptsExceeded'],
  ['RESET_CODE_INVALID', 'resetCodeInvalid'],
  ['RESET_LINK_INVALID', 'resetLinkInvalid'],

  ['PASSWORD_TOO_LONG', 'passwordTooLong'],
  ['CURRENT_PASSWORD_WRONG', 'currentPasswordWrong'],

  ['USERNAME_INVALID', 'usernameInvalid'],
  ['USERNAME_RESERVED', 'usernameReserved'],
  ['USERNAME_TAKEN', 'usernameTaken'],
  ['USERNAME_CHANGE_LIMIT', 'usernameChangeLimit'],
]);

/** The message key of a backend error code. Unknown codes and backend faults share one message. */
export function accountErrorKey(code: string): string {
  return KEYS.get(code) ?? 'accountErrorGeneral';
}

export interface AccountErrorMessage {
  key: string;
  values?: Record<string, number>;
}

/** Like accountErrorKey, with the attempts or the time left when the server said how much. */
export function accountErrorMessage(code: string, meta: AccountErrorMeta = {}): AccountErrorMessage {
  const { attemptsLeft, retryAfterSeconds } = meta;
  if (code === 'CODE_INVALID' && attemptsLeft !== undefined) {
    // That was the last attempt: the next one is refused whatever it says.
    if (attemptsLeft <= 0) return { key: accountErrorKey('CODE_ATTEMPTS_EXCEEDED') };
    return { key: 'codeInvalidLeft', values: { attemptsLeft } };
  }
  if (code === 'CODE_COOLDOWN' && retryAfterSeconds !== undefined) {
    return { key: 'codeCooldownSeconds', values: { seconds: retryAfterSeconds } };
  }
  if (code === 'EMAIL_DAILY_LIMIT' && retryAfterSeconds !== undefined) {
    return { key: 'emailDailyLimitHours', values: { hours: Math.ceil(retryAfterSeconds / 3600) } };
  }
  return { key: accountErrorKey(code) };
}
