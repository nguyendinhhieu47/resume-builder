import type { StoredDocumentRecord } from '@/lib/workspace/types';

export type StoredChange =
  | { type: 'trash' | 'restore'; id: string }
  | { type: 'rename'; id: string; title: string }
  | { type: 'share'; id: string; isPublic: boolean };

/**
 * Whether the stored documents show the change. The repository hides some refusals of the server
 * and changes only its local copy, so an action without an error may still not have happened.
 */
export function isStored(change: StoredChange, active: StoredDocumentRecord[]): boolean {
  const doc = active.find((item) => item.id === change.id);
  switch (change.type) {
    case 'trash':
      return !doc;
    case 'restore':
      return Boolean(doc);
    case 'rename':
      return doc?.title === change.title;
    case 'share':
      return doc?.isPublic === change.isPublic;
  }
}

const read = (error: unknown) => (error ?? {}) as { status?: unknown; code?: unknown };

/** The session is over. An outage of the sign-in service is a 503 and must not sign anyone out. */
export function isSignedOut(error: unknown): boolean {
  return read(error).status === 401;
}

/** Two refusals that trying again does not change: a guest needs an account for them. */
export function failureReason(error: unknown): 'guest-full' | 'guest-share' | 'other' {
  const { code } = read(error);
  if (code === 'GUEST_QUOTA_EXCEEDED') return 'guest-full';
  if (code === 'GUEST_PUBLIC_SHARE_FORBIDDEN') return 'guest-share';
  return 'other';
}
