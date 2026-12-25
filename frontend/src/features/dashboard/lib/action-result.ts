import { isGuestFull } from '../../../lib/api-failure.ts';

export { isSignedOut } from '../../../lib/api-failure.ts';

export type StoredChange =
  | { type: 'trash' | 'restore' | 'duplicate' }
  | { type: 'rename'; title: string }
  | { type: 'share'; isPublic?: boolean; sharePassword?: string };

/** Two refusals that trying again does not change: a guest needs an account for them. */
export function failureReason(error: unknown): 'guest-full' | 'guest-share' | 'other' {
  if (isGuestFull(error)) return 'guest-full';
  const { code } = (error ?? {}) as { code?: unknown };
  if (code === 'GUEST_PUBLIC_SHARE_FORBIDDEN') return 'guest-share';
  return 'other';
}
