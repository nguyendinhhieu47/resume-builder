import type { StoredDocumentRecord } from '@/lib/workspace/types';

export type StoredChange =
  | { type: 'trash' | 'restore' | 'duplicate' }
  | { type: 'rename'; title: string }
  | { type: 'share'; isPublic?: boolean; sharePassword?: string };

/**
 * Whether the stored documents show the change. The repository hides some refusals of the server
 * and changes only its local copy, so an action without an error may still not have happened.
 * `sent` is what the repository answered: for a copy, the new document.
 */
export function isStored(
  change: StoredChange,
  id: string,
  active: StoredDocumentRecord[],
  sent?: unknown,
): boolean {
  const doc = active.find((item) => item.id === id);
  switch (change.type) {
    case 'trash':
      return !doc;
    case 'restore':
      return Boolean(doc);
    case 'duplicate': {
      const copy = sent as StoredDocumentRecord | null | undefined;
      return Boolean(copy) && active.some((item) => item.id === copy?.id);
    }
    case 'rename':
      return doc?.title === change.title;
    case 'share':
      return change.isPublic === undefined ? Boolean(doc) : doc?.isPublic === change.isPublic;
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
