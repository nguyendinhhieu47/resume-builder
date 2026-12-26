/**
 * @file reset-state.ts
 * @description What the forgotten-password page shows after each answer. Pure;
 * `forgot-password-form.tsx` makes the calls and moves the focus.
 */

import { accountErrorMessage, type AccountErrorMessage } from '../../../lib/auth/account-errors.ts';
import type { AccountResult } from '../../../lib/auth/account-result.ts';
import type { AuthFieldErrors } from './auth-form.ts';

type Refusal = Extract<AccountResult<unknown>, { ok: false }>;

/** The first step, asking for a code, was refused. */
export function forgotRefused({ code, meta }: Refusal): {
  errors: AuthFieldErrors;
  formError: AccountErrorMessage | null;
} {
  if (code === 'VALIDATION_ERROR') return { errors: { email: 'emailInvalid' }, formError: null };
  return { errors: {}, formError: accountErrorMessage(code, meta) };
}

/** The second step: the code and the new password, or after the email's link the password alone. */
export interface ResetState {
  errors: AuthFieldErrors;
  isCodeRefused: boolean;
  /** The email's link has been used, replaced or has run out. */
  isLinkRefused: boolean;
  formError: AccountErrorMessage | null;
  isResent: boolean;
  /** Stays set while the browser moves on to the sign-in page. */
  isDone: boolean;
}

export const RESET_START: ResetState = {
  errors: {},
  isCodeRefused: false,
  isLinkRefused: false,
  formError: null,
  isResent: false,
  isDone: false,
};

export function inputChecked(errors: AuthFieldErrors): ResetState {
  return { ...RESET_START, errors };
}

export function resetAnswered(result: AccountResult<unknown>): ResetState {
  if (result.ok) return { ...RESET_START, isDone: true };
  if (result.code === 'RESET_CODE_INVALID') return { ...RESET_START, isCodeRefused: true };
  if (result.code === 'RESET_LINK_INVALID') return { ...RESET_START, isLinkRefused: true };
  if (result.code === 'PASSWORD_TOO_LONG') return inputChecked({ password: 'passwordTooLong' });
  return { ...RESET_START, formError: accountErrorMessage(result.code, result.meta) };
}

export function resendAnswered(result: AccountResult): ResetState {
  if (result.ok) return { ...RESET_START, isResent: true };
  return { ...RESET_START, formError: accountErrorMessage(result.code, result.meta) };
}

export function typedInto(state: ResetState, field: 'code' | 'password'): ResetState {
  return {
    ...state,
    errors: { ...state.errors, [field]: undefined },
    isCodeRefused: field === 'code' ? false : state.isCodeRefused,
  };
}

/** The field to go to: the first one with something to correct. */
export function resetFocus({ errors, isCodeRefused }: ResetState): 'code' | 'password' | null {
  if (isCodeRefused || errors.code) return 'code';
  return errors.password ? 'password' : null;
}

/**
 * The reset ended every session of the account, so its cookies must go; only a known guest keeps
 * theirs, because signing in next offers to move the guest's work into the account.
 * `signedOut`: there was a session, so what this browser holds for it goes too.
 */
export function sessionAfterReset(
  user: { isAnonymous?: boolean } | null,
  hasAccessToken: boolean
): { clearsCookies: boolean; signedOut: boolean } {
  const isGuest = user?.isAnonymous === true;
  return { clearsCookies: !isGuest, signedOut: !isGuest && (user !== null || hasAccessToken) };
}
