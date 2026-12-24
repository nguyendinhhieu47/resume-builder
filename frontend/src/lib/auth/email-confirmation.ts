/**
 * @file email-confirmation.ts
 * @description What an unconfirmed email address holds back. The server decides; this says what
 * to show before and after it has.
 */

import type { AccountSnapshot } from './account-store.ts';

/** `settled` covers everyone with nothing to do: confirmed, guests, and servers without email. */
export type EmailState = 'unknown' | 'unconfirmed' | 'settled';

export function emailState({ status, account }: AccountSnapshot): EmailState {
  if (status === 'signed-out') return 'settled';
  if (!account) return 'unknown';
  const mustConfirm = !account.isAnonymous && !account.emailVerified && account.emailServiceEnabled;
  return mustConfirm ? 'unconfirmed' : 'settled';
}

export interface PublishBlockFacts {
  isPublic: boolean;
  email: EmailState;
  /** Set when the server refused to publish: what was known about the address then. */
  refusal: { emailThen: EmailState } | null;
}

/** Whether the public switch is off for want of a confirmed address. A public document never is. */
export function isPublishBlocked({ isPublic, email, refusal }: PublishBlockFacts): boolean {
  if (isPublic) return false;
  if (email === 'unconfirmed') return true;
  if (!refusal) return false;
  const confirmedSince = email === 'settled' && refusal.emailThen !== 'settled';
  return !confirmedSince;
}

/** Also true for an error with a translated message that keeps the server's one as its cause. */
export function isEmailNotVerified(error: unknown): boolean {
  const { code, cause } = (error ?? {}) as { code?: unknown; cause?: { code?: unknown } };
  return code === 'EMAIL_NOT_VERIFIED' || cause?.code === 'EMAIL_NOT_VERIFIED';
}
