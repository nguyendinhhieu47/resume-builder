/**
 * @file use-account.ts
 * @description The signed-in account (`GET /auth/me`) for client components.
 */

'use client';

import { useEffect, useSyncExternalStore } from 'react';

import { AuthUserSchema, type AuthUser } from '@/contracts/auth.contract';
import { apiClient, refreshClientSession } from '@/lib/api-client';

import { LOADING, createAccountStore } from './account-store';
import { createAccountWatch } from './account-watch';
import { getClientSessionSnapshot, subscribeAccountBroadcast, subscribeClientSession } from './client-session';

const store = createAccountStore({
  currentUserId: () => {
    const user = getClientSessionSnapshot();
    return user && !user.isAnonymous ? user.id : null;
  },
  fetchMe: () => apiClient<AuthUser>('/auth/me', { schema: AuthUserSchema, cache: 'no-store' }),
  refresh: refreshClientSession,
});

/** One set of listeners for the page, or every component would ask again on each change. */
const watch = createAccountWatch(store, ({ onReturn, onChange, onSessionChange }) => {
  // Phones do not always fire focus when the person returns from another app.
  const onVisible = () => {
    if (document.visibilityState === 'visible') onReturn();
  };
  window.addEventListener('focus', onReturn);
  document.addEventListener('visibilitychange', onVisible);
  const stopBroadcast = subscribeAccountBroadcast(onChange);
  // Also runs for every write to local storage in another tab, so it must not always ask.
  const stopSession = subscribeClientSession(onSessionChange);
  return () => {
    window.removeEventListener('focus', onReturn);
    document.removeEventListener('visibilitychange', onVisible);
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
  const snapshot = useSyncExternalStore(
    store.subscribe,
    isCachedEnough ? store.getCurrentSnapshot : store.getSnapshot,
    () => LOADING,
  );

  useEffect(() => watch(isCachedEnough), [isCachedEnough]);

  return { ...snapshot, reload: store.reload, update: store.update };
}
