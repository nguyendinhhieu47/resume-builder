/**
 * @file use-credits.ts
 * @description The credits of this browser's person, for components.
 */

'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { subscribeAccountBroadcast } from '@/lib/auth/client-session';
import { sharedSubscription } from '@/lib/auth/shared-subscription';

import { creditsStore as store, currentUserId } from '../lib/credits';
import { subscribeSharedCredits } from '../lib/credits-channel';
import { LOADING_GUEST, type CreditsSnapshot } from '../lib/credits-store';
import { ezcvAccess, type EzcvAccess } from '../lib/ezcv-access';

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
  const stopShared = subscribeSharedCredits(store.receive);
  return () => {
    window.removeEventListener('focus', onReturn);
    window.removeEventListener('online', onReturn);
    document.removeEventListener('visibilitychange', onReturn);
    window.removeEventListener('ezcv:session-changed', onSession);
    window.removeEventListener('storage', onStorage);
    stopAccount();
    stopShared();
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
