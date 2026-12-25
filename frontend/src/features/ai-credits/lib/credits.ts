/**
 * @file credits.ts
 * @description The credits of this browser's person, one reading for the whole page and every tab.
 * For a request that is sent now; components use the hook `use-credits.ts`.
 */

import { CreditsOverviewSchema, EzcvOfferSchema, type CreditsOverview } from '@/contracts/billing.contract';
import { apiClient } from '@/lib/api-client';
import { getClientSessionSnapshot } from '@/lib/auth/client-session';

import { shareCredits } from './credits-channel';
import { createCreditsStore } from './credits-store';

/** A slow balance must not hold up a request for longer; the server decides anyway. */
const MAX_WAIT_MS = 4000;

export const currentUserId = () => {
  const user = getClientSessionSnapshot();
  return user && !user.isAnonymous ? user.id : null;
};

/** Guests have no balance; what they may see is the same for everybody, and needs no session. */
async function fetchOverview(isRegistered: boolean): Promise<CreditsOverview> {
  if (isRegistered) {
    return apiClient('/billing/credits', { schema: CreditsOverviewSchema, cache: 'no-store' });
  }
  const { configured, unlimited } = await apiClient('/billing/packs', { schema: EzcvOfferSchema, cache: 'no-store' });
  const isOpen = configured && unlimited;
  return {
    configured,
    unlimited,
    available: isOpen,
    reason: isOpen ? null : configured ? 'REGISTRATION_REQUIRED' : 'AI_NOT_CONFIGURED',
    free: 0,
    paid: 0,
    next: null,
    trialExhausted: false,
    resumesAt: null,
    trialPending: false,
    trialUsedBefore: false,
  };
}

export const creditsStore = createCreditsStore({ currentUserId, fetchOverview, share: shareCredits });

export const creditsNow = creditsStore.getSnapshot;
export const refreshCredits = creditsStore.refresh;

/** Waits for the first reading, but not for long. */
export function creditsReady(): Promise<void> {
  return Promise.race([creditsStore.ready(), new Promise<void>((resolve) => setTimeout(resolve, MAX_WAIT_MS))]);
}

/** After a lost connection: the server settles the credit once it notices, a moment later. */
export function recheckCredits(): void {
  void refreshCredits();
  for (const ms of [3000, 10_000]) setTimeout(() => void refreshCredits(), ms);
}
