import { isGuestFull, isSignedOut } from '../../../lib/api-failure.ts';

/** Why no résumé was created. Trying again helps only with `other`. */
export type CreateFailure = 'signed-out' | 'guest-full' | 'other';

export function createFailure(error: unknown): CreateFailure {
  if (isSignedOut(error)) return 'signed-out';
  return isGuestFull(error) ? 'guest-full' : 'other';
}
