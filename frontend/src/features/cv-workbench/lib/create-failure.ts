/**
 * Why no résumé was created. Trying again does not help a session that has ended (401) or a guest
 * account that is full; an outage of the sign-in service is a 503 and counts as `other`.
 */
export type CreateFailure = 'signed-out' | 'guest-full' | 'other';

export function createFailure(error: unknown): CreateFailure {
  const { status, code } = (error ?? {}) as { status?: unknown; code?: unknown };
  if (status === 401) return 'signed-out';
  return code === 'GUEST_QUOTA_EXCEEDED' ? 'guest-full' : 'other';
}
