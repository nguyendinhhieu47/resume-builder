/**
 * @file ezcv-access.ts
 * @description What the server's overview means for one person. The server decides who may use
 * EzCV AI; this only says what to show before and after it has.
 */

import type { AiProvider } from '../../../contracts/ai.contract.ts';
import type { CreditsOverview } from '../../../contracts/billing.contract.ts';

export interface CreditsView {
  /** Signed in with an account; a guest and a visitor are not. */
  isRegistered: boolean;
  /** Null while it is being read, and when it cannot be. */
  overview: CreditsOverview | null;
}

/**
 * - `off`: not offered here, or not known to be (guests), so nothing mentions it.
 * - `guest`, `unconfirmed`: one step is missing first.
 * - `empty`, `paused`: usable again after buying or waiting.
 * - `unknown`: usable without a number; the server decides.
 */
export type EzcvAccess = 'off' | 'guest' | 'unconfirmed' | 'empty' | 'paused' | 'ready' | 'unknown';

const ACCESS_OF_REASON: Record<string, EzcvAccess> = {
  REGISTRATION_REQUIRED: 'guest',
  EMAIL_NOT_VERIFIED: 'unconfirmed',
  AI_NOT_CONFIGURED: 'off',
  AI_PAUSED_TODAY: 'paused',
  AI_BUDGET_REACHED: 'paused',
  CREDITS_EXHAUSTED: 'empty',
};

export function ezcvAccess({ isRegistered, overview }: CreditsView): EzcvAccess {
  if (!overview) return isRegistered ? 'unknown' : 'off';
  if (!overview.configured) return 'off';
  if (overview.available) return 'ready';
  return ACCESS_OF_REASON[overview.reason ?? ''] ?? 'unknown';
}

/** Whether credits mean anything here: not on a server without EzCV AI, or with it for free. */
export const countsCredits = (view: CreditsView): boolean => ezcvAccess(view) !== 'off' && !view.overview?.unlimited;

/** Whether a request to this AI takes one, as far as is known. */
export const usesCredit = (provider: AiProvider, view: CreditsView): boolean => provider === 'ezcv' && countsCredits(view);

/** How many credits can be used now, or null where a number would say nothing. */
export function creditsLeft(overview: CreditsOverview | null): number | null {
  if (!overview || overview.unlimited || !overview.configured) return null;
  if (overview.reason === 'REGISTRATION_REQUIRED' || overview.reason === 'EMAIL_NOT_VERIFIED') return null;
  return overview.paid + (overview.trialExhausted ? 0 : overview.free);
}

/**
 * How many free credits rest because the month's budget for them is used up. `resumesAt` does not
 * belong to them: it is null while paid credits work, and names the end of another pause otherwise.
 */
export function restingFree(overview: CreditsOverview | null): number {
  return overview?.trialExhausted && creditsLeft(overview) !== null ? overview.free : 0;
}

/** Why this account has no free credits, as the key of the sentence that says so. */
export function missingTrial(overview: CreditsOverview | null): 'freeTomorrow' | 'freeUsedBefore' | null {
  if (overview?.trialPending) return 'freeTomorrow';
  return overview?.trialUsedBefore ? 'freeUsedBefore' : null;
}
