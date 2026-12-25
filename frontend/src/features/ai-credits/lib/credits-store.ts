/**
 * @file credits-store.ts
 * @description The person's credits as the server knows them, shared by everything on the page
 * that shows them. Pure, with its requests injected; `use-credits.ts` connects it to the browser.
 */

import type { CreditsOverview } from '../../../contracts/billing.contract.ts';
import type { CreditsView } from './ezcv-access.ts';

export interface CreditsSnapshot extends CreditsView {
  status: 'loading' | 'ready' | 'unavailable';
}

export interface CreditsStoreDeps {
  /** Who is signed in with an account, or null for a guest or a visitor. */
  currentUserId: () => string | null;
  fetchOverview: (isRegistered: boolean) => Promise<CreditsOverview>;
  /** Tells the other tabs about a balance that changed. */
  share: (userId: string, overview: CreditsOverview) => void;
}

const LOADING: CreditsSnapshot = { status: 'loading', isRegistered: true, overview: null };
export const LOADING_GUEST: CreditsSnapshot = { ...LOADING, isRegistered: false };

/** An outage does not change what kind of server this is. */
const outlivesOutage = (overview: CreditsOverview | null) =>
  overview && (overview.unlimited || !overview.configured) ? overview : null;

export function createCreditsStore({ currentUserId, fetchOverview, share }: CreditsStoreDeps) {
  let snapshot = LOADING_GUEST;
  /** Whom the snapshot is about; undefined before the first reading. */
  let owner: string | null | undefined;
  let inFlight: { userId: string | null; done: Promise<void> } | null = null;
  // Changes went unnoticed while nobody was listening.
  let isStale = true;
  let isWatched = false;
  // Grows with every reading; an answer to an older request is out of date.
  let latest = 0;
  const listeners = new Set<() => void>();

  const show = (userId: string | null, next: CreditsSnapshot) => {
    owner = userId;
    snapshot = next;
    isStale = !isWatched;
    listeners.forEach((listener) => listener());
  };

  function getSnapshot(): CreditsSnapshot {
    const userId = currentUserId();
    if (userId === owner) return snapshot;
    return userId ? LOADING : LOADING_GUEST;
  }

  /** Asks the server now, whatever is already on its way. */
  function refresh(): Promise<void> {
    const request = ++latest;
    const userId = currentUserId();
    const isRegistered = userId !== null;
    const run = fetchOverview(isRegistered)
      .catch(() => null)
      .then((overview) => {
        if (inFlight?.done === run) inFlight = null;
        if (request !== latest || currentUserId() !== userId) return;
        const before = getSnapshot().overview;
        if (!overview) return show(userId, { status: 'unavailable', isRegistered, overview: outlivesOutage(before) });
        show(userId, { status: 'ready', isRegistered, overview });
        if (userId && JSON.stringify(before) !== JSON.stringify(overview)) share(userId, overview);
      });
    inFlight = { userId, done: run };
    return run;
  }

  /** The reading on its way for whoever is signed in now, or a new one. */
  const join = () => (inFlight?.userId === currentUserId() ? inFlight.done : refresh());

  const isCurrent = () => !isStale && currentUserId() === owner && snapshot.status === 'ready';

  return {
    getSnapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setWatched(value: boolean) {
      isWatched = value;
      if (!value) isStale = true;
    },
    refresh,
    /** Like refresh, but joins a reading that is already on its way. */
    load: join,
    /** Asks only when somebody else is signed in than the balance is about, or it may be out of date. */
    sync(): Promise<void> {
      if (!isStale && currentUserId() === owner) return Promise.resolve();
      return join();
    },
    /** Resolves once the balance has been read: reading it is what gives the free credits. */
    ready: (): Promise<void> => inFlight === null && isCurrent() ? Promise.resolve() : join(),
    /** What another tab has read. */
    receive(userId: string, overview: CreditsOverview) {
      if (userId !== currentUserId()) return;
      latest++;
      show(userId, { status: 'ready', isRegistered: true, overview });
    },
  };
}
