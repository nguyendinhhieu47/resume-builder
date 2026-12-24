/**
 * @file email-change.ts
 * @description Changing the email address, step by step: the new address with the current
 * password, then the code sent to it. Pure; `use-email-change.ts` makes the calls. Messages are
 * keys of `workspace.auth`.
 */

import type { AuthUser } from '../../../contracts/auth.contract.ts';
import { ForgotPasswordRequestSchema } from '../../../contracts/auth.contract.ts';
import { accountErrorMessage, type AccountErrorMessage } from '../../../lib/auth/account-errors.ts';
import type { AccountRefusal, AccountResult } from '../../../lib/auth/account-result.ts';

export type EmailAccount = Pick<AuthUser, 'email' | 'pendingEmail' | 'pendingEmailResendAvailableAt'>;

type Field = 'address' | 'password' | 'code';

export interface EmailChangeState {
  step: 'address' | 'code';
  /** What was typed; at the code, where the code was sent. */
  address: string;
  password: string;
  code: string;
  /** The waiting change last read from the account. */
  seen: string | null;
  errors: Partial<Record<Field, AccountErrorMessage>>;
  formError: AccountErrorMessage | null;
  isResent: boolean;
}

const NO_MESSAGES = { errors: {}, formError: null, isResent: false };

/** Every code sent has its own time, so a new one for the same address is told apart. */
const waitingChange = ({ pendingEmail, pendingEmailResendAvailableAt }: EmailAccount): string | null =>
  pendingEmail ? `${pendingEmail} ${pendingEmailResendAvailableAt ?? ''}` : null;

export function startEmailChange(account: EmailAccount): EmailChangeState {
  return {
    ...NO_MESSAGES,
    step: account.pendingEmail ? 'code' : 'address',
    address: account.pendingEmail ?? '',
    password: '',
    code: '',
    seen: waitingChange(account),
  };
}

function atCode(state: EmailChangeState, address: string): EmailChangeState {
  return { ...state, ...NO_MESSAGES, step: 'code', address, password: '', code: '' };
}

function atAddress(state: EmailChangeState, messages: Partial<EmailChangeState> = {}): EmailChangeState {
  return { ...state, ...NO_MESSAGES, step: 'address', password: '', code: '', ...messages };
}

/**
 * Follows the account; answers the same object when there is nothing new. The code field, once
 * shown, stays: a change that ends meanwhile gets an answer, not a form that disappears. Only one
 * that has been made, here or in another tab, starts afresh.
 */
export function seeAccount(state: EmailChangeState, account: EmailAccount): EmailChangeState {
  if (state.step === 'code' && state.address === account.email) return startEmailChange(account);
  const seen = waitingChange(account);
  if (seen === state.seen) return state;
  const isShown = state.step === 'code' && state.address === account.pendingEmail;
  if (!account.pendingEmail || isShown) return { ...state, seen };
  // Sent from another tab.
  return { ...atCode(state, account.pendingEmail), seen };
}

export function typed(state: EmailChangeState, field: Field, value: string): EmailChangeState {
  return { ...state, [field]: value, errors: { ...state.errors, [field]: undefined } };
}

/** Before asking the server: without old messages, and with what is missing or wrong. */
export function checkRequest(state: EmailChangeState): EmailChangeState {
  const address = state.address.trim();
  const errors: EmailChangeState['errors'] = {};
  if (!address) {
    errors.address = { key: 'emailRequired' };
  } else {
    const issue = ForgotPasswordRequestSchema.safeParse({ email: address }).error?.issues[0];
    if (issue) errors.address = { key: issue.code === 'too_big' ? 'emailTooLong' : 'emailInvalid' };
  }
  if (!state.password) errors.password = { key: 'passwordRequired' };
  return { ...state, ...NO_MESSAGES, address, errors };
}

export function requestAnswered(
  state: EmailChangeState,
  result: AccountResult<EmailAccount>
): EmailChangeState {
  if (result.ok) {
    const { data } = result;
    return { ...atCode(state, data.pendingEmail ?? state.address), seen: waitingChange(data) };
  }
  const { code, meta } = result;
  const message = accountErrorMessage(code, meta);
  switch (code) {
    case 'CURRENT_PASSWORD_WRONG':
      return { ...state, errors: { password: message } };
    case 'VALIDATION_ERROR':
      return { ...state, errors: { address: { key: 'emailInvalid' } } };
    case 'EMAIL_TAKEN':
    case 'EMAIL_UNCHANGED':
      return { ...state, errors: { address: message } };
    case 'CODE_COOLDOWN':
      // The countdown says it.
      return state;
    case 'EMAIL_SEND_FAILED':
      return atAddress(state, { formError: message });
    default:
      return { ...state, formError: message };
  }
}

/** What was typed cannot be a code; the server was not asked. */
export function codeRefused(state: EmailChangeState, key: string): EmailChangeState {
  return { ...state, ...NO_MESSAGES, errors: { code: { key } } };
}

export function withoutMessages(state: EmailChangeState): EmailChangeState {
  return { ...state, ...NO_MESSAGES };
}

/** Refusals after which there is no code to type any more; null for the others. */
function startedOver(state: EmailChangeState, { code, meta }: AccountRefusal): EmailChangeState | null {
  const message = accountErrorMessage(code, meta);
  // The earlier code went with the one that could not be sent.
  if (code === 'CODE_EXPIRED' || code === 'EMAIL_SEND_FAILED') return atAddress(state, { formError: message });
  if (code === 'EMAIL_TAKEN') return atAddress(state, { errors: { address: message } });
  return null;
}

export function askedAgain(state: EmailChangeState, result: AccountResult): EmailChangeState {
  if (result.ok) return { ...state, ...NO_MESSAGES, code: '', isResent: true };
  if (result.code === 'CODE_COOLDOWN') return state;
  return (
    startedOver(state, result) ?? { ...state, formError: accountErrorMessage(result.code, result.meta) }
  );
}

export function confirmRefused(state: EmailChangeState, refusal: AccountRefusal): EmailChangeState {
  const { code, meta } = refusal;
  const message = accountErrorMessage(code, meta);
  if (code === 'CODE_INVALID' || code === 'CODE_ATTEMPTS_EXCEEDED') return { ...state, errors: { code: message } };
  return startedOver(state, refusal) ?? { ...state, formError: message };
}

export function otherAddress(state: EmailChangeState): EmailChangeState {
  return atAddress(state);
}

/** Called off. The account may name the change for a moment longer; `seen` keeps that from counting. */
export function calledOff(state: EmailChangeState): EmailChangeState {
  return atAddress(state, { address: '' });
}

/**
 * The dialog is closed. It opens again at the code while one is waiting, else with the address
 * typed so far; nothing secret and no message stays.
 */
export function leftBehind(state: EmailChangeState, account: EmailAccount): EmailChangeState {
  const start = startEmailChange(account);
  return account.pendingEmail ? start : { ...start, address: state.address };
}
