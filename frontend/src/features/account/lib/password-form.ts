/**
 * @file password-form.ts
 * @description Checks and refusals of the dialogs that ask for the current password. Pure.
 * Messages are keys of `workspace.auth`.
 */

import { accountErrorMessage, type AccountErrorMessage } from '../../../lib/auth/account-errors.ts';
import type { AccountRefusal } from '../../../lib/auth/account-result.ts';
import { newPasswordProblem } from '../../../lib/auth/field-problems.ts';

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
  const problem = next === undefined ? undefined : newPasswordProblem(next);
  if (problem) errors.next = { key: problem };
  return errors;
}

/** `hasNew`: the form also asks for a new password. Without that field its errors go under the form. */
export function passwordRefused({ code, meta }: AccountRefusal, { hasNew } = { hasNew: true }): PasswordFormState {
  const message = accountErrorMessage(code, meta);
  if (code === 'CURRENT_PASSWORD_WRONG') return { errors: { current: message }, formError: null };
  if (!hasNew) return { errors: {}, formError: message };
  switch (code) {
    case 'PASSWORD_TOO_LONG':
      return { errors: { next: message }, formError: null };
    case 'VALIDATION_ERROR':
      return { errors: { next: { key: 'passwordTooShort' } }, formError: null };
    default:
      return { errors: {}, formError: message };
  }
}
