/**
 * Backend code returned when a refresh token was already rotated a few seconds ago,
 * i.e. another tab refreshed first and has already set fresh cookies.
 */
export const CONCURRENT_REFRESH_CODE = 'INVALID_TOKEN';

/** True when a refresh failure is a harmless concurrent-refresh race, not a dead session. */
export function isConcurrentRefreshFailure(code: unknown): boolean {
  return code === CONCURRENT_REFRESH_CODE;
}

export type RefreshFailureOutcome = 'rate-limited' | 'concurrent' | 'unavailable' | 'expired';

/** What the refresh route does when the backend answers with an error. Only 'expired' signs out. */
export function refreshFailureOutcome(status: number, code: unknown): RefreshFailureOutcome {
  if (status === 429) return 'rate-limited';
  if (isConcurrentRefreshFailure(code)) return 'concurrent';
  // The backend's own fault says nothing about the session.
  return status >= 500 ? 'unavailable' : 'expired';
}
