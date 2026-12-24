/**
 * @file use-account.ts
 * @description The signed-in account (`GET /auth/me`) for client components.
 */

'use client';

import { useEffect, useSyncExternalStore } from 'react';

import { AuthUserSchema, type AuthUser } from '@/contracts/auth.contract';
import { apiClient, refreshClientSession } from '@/lib/api-client';

import { LOADING, createAccountStore } from './account-store';
import { getClientSessionSnapshot, subscribeAccountBroadcast, subscribeClientSession } from './client-session';
import { sharedSubscription } from './shared-subscription';

const store = createAccountStore({
  currentUserId: () => {
    const user = getClientSessionSnapshot();
    return user && !user.isAnonymous ? user.id : null;
  },
  fetchMe: () => apiClient<AuthUser>('/auth/me', { schema: AuthUserSchema, cache: 'no-store' }),
  refresh: refreshClientSession,
});

const load = () => void store.load();
const sync = () => void store.sync();
const reload = () => void store.reload();
const loadWhenVisible = () => {
  if (document.visibilityState === 'visible') load();
};

/** One set of listeners for the page, or every component would ask again on each change. */
const watch = sharedSubscription(() => {
  window.addEventListener('focus', load);
  // Phones do not always fire focus when the person returns from another app.
  document.addEventListener('visibilitychange', loadWhenVisible);
  const stopBroadcast = subscribeAccountBroadcast(reload);
  // Also runs for every write to local storage in another tab, so it must not always ask.
  const stopSession = subscribeClientSession(sync);
  return () => {
    window.removeEventListener('focus', load);
    document.removeEventListener('visibilitychange', loadWhenVisible);
    stopBroadcast();
    stopSession();
  };
});

interface UseAccountOptions {
  /** For what only hints at the account's state: what the page already has will do on mount. */
  isCachedEnough?: boolean;
}

/**
 * The registered account of this browser, read again whenever the person comes back to the page or
 * another tab changes something. `signed-out` also stands for a guest: no request is made for one.
 * `reload` asks again after a call that returns nothing; `update` shows what a call returned.
 */
export function useAccount({ isCachedEnough = false }: UseAccountOptions = {}) {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, () => LOADING);

  useEffect(() => {
    if (isCachedEnough) sync();
    else load();
    return watch();
  }, [isCachedEnough]);

  return { ...snapshot, reload: store.reload, update: store.update };
}
