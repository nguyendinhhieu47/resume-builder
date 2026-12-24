/**
 * @file guest-summary.ts
 * @description Loads what a guest has on the server, which also proves their token is good: the
 * sign-in and sign-up actions ignore an expired one and would leave the guest's work behind.
 */

import type { GuestSummary } from '../../../contracts/auth.contract.ts';

export interface GuestSummaryDeps {
  fetchSummary: () => Promise<GuestSummary>;
  /** Renews the access token; apiClient does not do that for /auth/ paths. */
  refresh: () => Promise<unknown>;
  /** The longest a caller waits, the refresh included. */
  timeoutMs: number;
}

export function createGuestSummaryLoader({ fetchSummary, refresh, timeoutMs }: GuestSummaryDeps) {
  let inFlight: Promise<GuestSummary | 'failed'> | null = null;

  const attempt = async () => {
    try {
      return await fetchSummary();
    } catch (error) {
      if ((error as { status?: number }).status !== 401) throw error;
      await refresh();
      return fetchSummary();
    }
  };

  return function load(): Promise<GuestSummary | 'failed'> {
    inFlight ??= new Promise<GuestSummary | 'failed'>((resolve) => {
      const timer = setTimeout(() => resolve('failed'), timeoutMs);
      attempt()
        .then(resolve, () => resolve('failed'))
        .finally(() => clearTimeout(timer));
    }).finally(() => {
      inFlight = null;
    });
    return inFlight;
  };
}
