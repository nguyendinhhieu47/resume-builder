/** What a failed API call means for the person. Errors are read by shape, so an `ApiError` fits. */

const read = (error: unknown) => (error ?? {}) as { status?: unknown; code?: unknown };

/** The session is over. An outage of the sign-in service is a 503 and must not sign anyone out. */
export function isSignedOut(error: unknown): boolean {
  return read(error).status === 401;
}

/** A guest has as many documents as a guest may have: more need an account. */
export function isGuestFull(error: unknown): boolean {
  return read(error).code === 'GUEST_QUOTA_EXCEEDED';
}
