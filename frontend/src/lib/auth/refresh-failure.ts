/**
 * Backend code returned when a refresh token was already rotated a few seconds ago,
 * i.e. another tab refreshed first and has already set fresh cookies.
 */
export const CONCURRENT_REFRESH_CODE = 'INVALID_TOKEN';

/** True when a refresh failure is a harmless concurrent-refresh race, not a dead session. */
export function isConcurrentRefreshFailure(code: unknown): boolean {
  return code === CONCURRENT_REFRESH_CODE;
}
