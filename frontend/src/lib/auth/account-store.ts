/**
 * @file account-store.ts
 * @description The signed-in account as the server knows it, shared by everything on the page that
 * shows it. Pure, with its requests injected; `use-account.ts` connects it to the browser.
 */

import type { AuthUser } from '../../contracts/auth.contract.ts';
import type { ClientRefreshOutcome } from './refresh-failure.ts';

export type AccountSnapshot =
  | { status: 'loading' | 'signed-out' | 'unavailable'; account: null }
  | { status: 'ready'; account: AuthUser };

export interface AccountStoreDeps {
  fetchMe: () => Promise<AuthUser>;
  /** Renews the access token; apiClient does not do that for /auth/ paths. */
  refresh: () => Promise<ClientRefreshOutcome>;
  /** Who this browser is signed in as, or null for a guest or nobody. */
  currentUserId: () => string | null;
}

export const LOADING: AccountSnapshot = { status: 'loading', account: null };
const SIGNED_OUT: AccountSnapshot = { status: 'signed-out', account: null };
const UNAVAILABLE: AccountSnapshot = { status: 'unavailable', account: null };

export function createAccountStore({ fetchMe, refresh, currentUserId }: AccountStoreDeps) {
  let snapshot = LOADING;
  let inFlight: Promise<void> | null = null;
  // Nobody has been listening since the snapshot was read: it may have changed unnoticed.
  let isStale = false;
  // While nobody listens, an answer is out of date by the time somebody reads it.
  let isUnwatched = false;
  // Grows with every request and update; an answer to an older request is out of date.
  let latest = 0;
  const listeners = new Set<() => void>();

  const show = (next: AccountSnapshot) => {
    isStale = isUnwatched;
    snapshot = next;
    listeners.forEach((listener) => listener());
  };

  const attempt = async (): Promise<AccountSnapshot> => {
    try {
      return { status: 'ready', account: await fetchMe() };
    } catch (error) {
      if ((error as { status?: number }).status !== 401) return UNAVAILABLE;
    }
    const outcome = await refresh();
    if (outcome !== 'refreshed') return outcome === 'refused' ? SIGNED_OUT : UNAVAILABLE;
    try {
      return { status: 'ready', account: await fetchMe() };
    } catch {
      return UNAVAILABLE;
    }
  };

  function getSnapshot(): AccountSnapshot {
    const userId = currentUserId();
    if (!userId) return SIGNED_OUT;
    // Another account has signed in since.
    if (snapshot.account && snapshot.account.id !== userId) return LOADING;
    return snapshot;
  }

  /** Asks the server now, whatever is already on its way. */
  function reload(): Promise<void> {
    const request = ++latest;
    if (!currentUserId()) {
      show(SIGNED_OUT);
      return Promise.resolve();
    }
    if (snapshot.status === 'signed-out') show(LOADING);
    const run = attempt().then((next) => {
      if (inFlight === run) inFlight = null;
      if (request !== latest) return;
      // An outage does not take away what is already on screen.
      const isOutage = next.status === 'unavailable' && getSnapshot().status === 'ready';
      show(isOutage ? snapshot : next);
    });
    inFlight = run;
    return run;
  }

  return {
    getSnapshot,
    /** Like getSnapshot, but says `loading` rather than show what may be out of date. */
    getCurrentSnapshot: (): AccountSnapshot => (isStale && currentUserId() ? LOADING : getSnapshot()),
    /** Whether anything is listening for changes. What was read while nothing was is stale. */
    setWatched(isWatched: boolean) {
      isUnwatched = !isWatched;
      if (isUnwatched) isStale = true;
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    reload,
    /** Like reload, but joins a request that is already running. */
    load: (): Promise<void> => inFlight ?? reload(),
    /** Loads only when somebody else is signed in, or nobody, than what is shown. */
    sync(): Promise<void> {
      const userId = currentUserId();
      if (isStale) return inFlight ?? reload();
      if (!userId && snapshot === SIGNED_OUT) return Promise.resolve();
      if (userId && (snapshot.account?.id === userId || snapshot === UNAVAILABLE)) return Promise.resolve();
      return inFlight ?? reload();
    },
    /**
     * Shows what an account call returned; fields it left out keep their value. An answer for
     * somebody who is no longer signed in here comes too late to matter.
     */
    update(user: AuthUser) {
      if (user.id !== currentUserId()) return;
      latest++;
      show({ status: 'ready', account: { ...getSnapshot().account, ...user } });
    },
  };
}
