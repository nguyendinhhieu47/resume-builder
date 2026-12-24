/**
 * @file verify-state.ts
 * @description What the confirm-your-email page shows, step by step. Pure; `verify-email-form.tsx`
 * makes the calls and moves the focus.
 */

import { accountErrorMessage, type AccountErrorMessage } from '../../../lib/auth/account-errors.ts';
import { SERVICE_UNAVAILABLE, type AccountResult } from '../../../lib/auth/account-result.ts';

type Refusal = Extract<AccountResult<unknown>, { ok: false }>;

export interface VerifyState {
  /** Otherwise the page offers to send a code. */
  showsField: boolean;
  /** `resendAvailableAt` as last read: the server names a time as long as a code can be used. */
  seen: string | null;
  /** The time of a code the server has dropped, which the account may still name for a moment. */
  dropped: string | null;
  codeError: AccountErrorMessage | null;
  formError: AccountErrorMessage | null;
  isResent: boolean;
}

const NO_MESSAGES = { codeError: null, formError: null, isResent: false };

/** Errors about the code itself; they belong to the field. */
const CODE_ERRORS = new Set(['CODE_INVALID', 'CODE_EXPIRED', 'CODE_ATTEMPTS_EXCEEDED']);

/** `isSent` is false when the email from registration did not go out. */
export function startVerify(availableAt: string | null | undefined, isSent: boolean): VerifyState {
  const showsField = Boolean(availableAt);
  return {
    ...NO_MESSAGES,
    showsField,
    seen: availableAt ?? null,
    dropped: null,
    formError: isSent || showsField ? null : accountErrorMessage('EMAIL_SEND_FAILED'),
  };
}

/**
 * Follows the account; answers the same object when there is nothing new. Once shown, the field
 * stays: a code that dies meanwhile gets an answer, not a form that disappears.
 */
export function seeAccount(state: VerifyState, availableAt: string | null | undefined): VerifyState {
  const seen = availableAt ?? null;
  if (seen === state.seen) return state;
  if (state.showsField || !seen || seen === state.dropped) return { ...state, seen };
  // Sent from another tab, so an error about sending is over.
  return { ...state, seen, showsField: true, formError: null };
}

export function clearVerifyMessages(state: VerifyState): VerifyState {
  return { ...state, ...NO_MESSAGES };
}

export function typedCode(state: VerifyState): VerifyState {
  return { ...state, codeError: null };
}

/** What was typed cannot be a code; the server was not asked. */
export function inputRefused(state: VerifyState, key: string): VerifyState {
  return { ...state, codeError: { key } };
}

export function confirmRefused(state: VerifyState, { code, meta }: Refusal): VerifyState {
  const message = accountErrorMessage(code, meta);
  return CODE_ERRORS.has(code) ? { ...state, codeError: message } : { ...state, formError: message };
}

export function sendAnswered(state: VerifyState, result: AccountResult): VerifyState {
  if (result.ok) return { ...state, showsField: true, isResent: state.showsField };
  // Another tab has just sent one: no error, only the wait.
  if (result.code === 'CODE_COOLDOWN') return { ...state, showsField: true };
  const formError = accountErrorMessage(result.code, result.meta);
  // The earlier code went with the one that could not be sent.
  if (result.code === 'EMAIL_SEND_FAILED') {
    return { ...state, showsField: false, dropped: state.seen, formError };
  }
  return { ...state, formError };
}

export type VerifyNextStep = 'finish' | 'fix-code' | 'ask-again' | 'stay';

export function afterVerifyFailure(code: string): VerifyNextStep {
  // By another tab, or a second press: what the person wanted is done.
  if (code === 'EMAIL_ALREADY_VERIFIED') return 'finish';
  if (CODE_ERRORS.has(code)) return 'fix-code';
  // The session may be over, or the code gone: the account tells.
  return code === SERVICE_UNAVAILABLE ? 'stay' : 'ask-again';
}
