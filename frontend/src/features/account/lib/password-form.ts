/**
 * @file password-form.ts
 * @description Checks and refusals of the dialogs that ask for the current password. Pure.
 * Messages are keys of `workspace.auth`.
 */

import { NewPasswordSchema } from '../../../contracts/auth.contract.ts';
import { accountErrorMessage, type AccountErrorMessage } from '../../../lib/auth/account-errors.ts';
import type { AccountRefusal } from '../../../lib/auth/account-result.ts';

export interface PasswordErrors {
  current?: AccountErrorMessage;
  next?: AccountErrorMessage;
}

export interface PasswordFormState {
  errors: PasswordErrors;
  formError: AccountErrorMessage | null;
}

export const NO_PASSWORD_ERRORS: PasswordFormState = { errors: {}, formError: null };

/** `next` is left out where no new password is set. */
export function checkPasswords({ current, next }: { current: string; next?: string }): PasswordErrors {
  const errors: PasswordErrors = {};
  // Nothing more: old passwords may be outside today's limits.
  if (!current) errors.current = { key: 'passwordRequired' };
  if (next === '') {
    errors.next = { key: 'passwordRequired' };
  } else if (next !== undefined) {
    const issue = NewPasswordSchema.safeParse(next).error?.issues[0];
    if (issue) errors.next = { key: issue.code === 'too_big' ? 'passwordTooLong' : 'passwordTooShort' };
  }
  return errors;
}

export function passwordRefused({ code, meta }: AccountRefusal): PasswordFormState {
  const message = accountErrorMessage(code, meta);
  switch (code) {
    case 'CURRENT_PASSWORD_WRONG':
      return { errors: { current: message }, formError: null };
    case 'PASSWORD_TOO_LONG':
      return { errors: { next: message }, formError: null };
    case 'VALIDATION_ERROR':
      return { errors: { next: { key: 'passwordTooShort' } }, formError: null };
    default:
      return { errors: {}, formError: message };
  }
}
