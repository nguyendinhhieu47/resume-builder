/**
 * @file use-credits.ts
 * @description The credits of this browser's person, one reading for the whole page and every tab.
 */

'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { CreditsOverviewSchema, EzcvOfferSchema, type CreditsOverview } from '@/contracts/billing.contract';
import { apiClient } from '@/lib/api-client';
import { getClientSessionSnapshot, subscribeAccountBroadcast } from '@/lib/auth/client-session';
import { sharedSubscription } from '@/lib/auth/shared-subscription';

import { createCreditsStore, LOADING_GUEST, type CreditsSnapshot } from '../lib/credits-store';
import { ezcvAccess, type EzcvAccess } from '../lib/ezcv-access';

const CHANNEL = 'ezcv_credits';
/** A slow balance must not hold up a request for longer; the server decides anyway. */
const MAX_WAIT_MS = 4000;

const currentUserId = () => {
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
  };
}

function share(userId: string, overview: CreditsOverview): void {
  if (typeof BroadcastChannel === 'undefined') return; // The other tabs read again when they get the focus.
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage({ userId, overview });
  channel.close();
}

const store = createCreditsStore({ currentUserId, fetchOverview, share });

/** One set of listeners for the page, however many components show the balance. */
const watch = sharedSubscription(() => {
  store.setWatched(true);
  const onReturn = () => {
    if (document.visibilityState === 'visible') void store.load();
  };
  // Signed in or out here, or the email address was just confirmed: that gives the free credits.
  const onSession = () => void (currentUserId() ? store.refresh() : store.sync());
  // Another tab wrote to the storage, which happens all the time.
  const onStorage = () => void store.sync();
  window.addEventListener('focus', onReturn);
  window.addEventListener('online', onReturn);
  document.addEventListener('visibilitychange', onReturn);
  window.addEventListener('ezcv:session-changed', onSession);
  window.addEventListener('storage', onStorage);
  const stopAccount = subscribeAccountBroadcast(onSession);

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = ({ data }: MessageEvent<{ userId: string; overview: unknown }>) => {
      // The other tab may still run another version of the app.
      const overview = CreditsOverviewSchema.safeParse(data?.overview);
      if (overview.success) store.receive(data.userId, overview.data);
    };
  }
  return () => {
    window.removeEventListener('focus', onReturn);
    window.removeEventListener('online', onReturn);
    document.removeEventListener('visibilitychange', onReturn);
    window.removeEventListener('ezcv:session-changed', onSession);
    window.removeEventListener('storage', onStorage);
    stopAccount();
    channel?.close();
    store.setWatched(false);
  };
});

export interface Credits extends CreditsSnapshot {
  access: EzcvAccess;
  /** Reads the balance again, here and for the other tabs. */
  refresh: () => Promise<void>;
}

/**
 * What the person has left and whether they can use EzCV AI. Read on mount, when the person comes
 * back to the page and after each request; reading it is also what gives the free credits.
 */
export function useCredits(): Credits {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, () => LOADING_GUEST);
  useEffect(() => {
    const leave = watch();
    void store.sync();
    return leave;
  }, []);
  return useMemo(() => ({ ...snapshot, access: ezcvAccess(snapshot), refresh: store.refresh }), [snapshot]);
}

/** Outside React, for a request that is sent now. */
export const creditsNow = store.getSnapshot;
export const refreshCredits = store.refresh;

/** Waits for the first reading, but not for long. */
export function creditsReady(): Promise<void> {
  return Promise.race([store.ready(), new Promise<void>((resolve) => setTimeout(resolve, MAX_WAIT_MS))]);
}

/** After a lost connection: the server settles the credit once it notices, a moment later. */
export function recheckCredits(): void {
  void store.refresh();
  for (const ms of [3000, 10_000]) setTimeout(() => void store.refresh(), ms);
}
