/**
 * What an ended session means on these screens. Errors are read by shape, so an `ApiError` fits.
 */

function errorField(err: unknown, field: 'status' | 'code'): unknown {
  return typeof err === 'object' && err !== null ? (err as Record<string, unknown>)[field] : undefined;
}

/** A 401 left over after the silent refresh. An auth outage is a 503 and is not one. */
export function isSignedOut(err: unknown): boolean {
  return errorField(err, 'status') === 401;
}

export function isAlreadyRevoked(err: unknown): boolean {
  return errorField(err, 'code') === 'TOKEN_NOT_FOUND';
}

/** Long-lived keys need an account: asking for one must never start a guest session. */
export function needsGuestSession(endpoint: '/me/tokens' | '/agent/pairings'): boolean {
  return endpoint === '/agent/pairings';
}

export type PanelView = 'unknown' | 'guest' | 'signed-in' | 'ended';

export function panelView({
  hydrated,
  user,
  wasSignedIn,
  refused,
}: {
  /** The browser has taken over; before that nobody knows who this is. */
  hydrated: boolean;
  user: { isAnonymous?: boolean } | null;
  /** Someone with an account has been on this page since it opened. */
  wasSignedIn: boolean;
  /** The server answered 401. */
  refused: boolean;
}): PanelView {
  if (!hydrated) return 'unknown';
  if (refused) return 'ended';
  if (user && !user.isAnonymous) return 'signed-in';
  return wasSignedIn ? 'ended' : 'guest';
}
