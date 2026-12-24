/**
 * @file fresh-session.ts
 * @description Runs an account Server Action from the browser with an access token that works.
 * The action cannot renew an expired one itself: the refresh cookie is sent to /api/auth/refresh only.
 */

import { refreshClientSession } from '../api-client.ts';
import { unavailableResult, type AccountResult } from './account-result.ts';
import type { ClientRefreshOutcome } from './refresh-failure.ts';

/**
 * Runs `action`; when the access token has expired, refreshes it and runs `action` once more.
 * UNAUTHORIZED in the result therefore means the session is over: send the person to sign in. Rarely
 * another tab was renewing the token and the second run still had the old one.
 */
export async function runWithFreshSession<T>(
  action: () => Promise<AccountResult<T>>,
  refresh: () => Promise<ClientRefreshOutcome> = refreshClientSession
): Promise<AccountResult<T>> {
  const result = await action();
  if (result.ok || result.code !== 'UNAUTHORIZED') return result;
  const outcome = await refresh();
  if (outcome === 'refreshed') return action();
  return outcome === 'unavailable' ? unavailableResult : result;
}
