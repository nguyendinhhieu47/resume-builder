import type { StoredDocumentRecord } from '@/lib/workspace/types';

/**
 * Sharing is about who can read a CV, so nothing here goes through the local mirror first: the
 * repository changes only its copy when the server does not answer, which would show as private a
 * document that is still public.
 */

export interface SharePatch {
  isPublic: boolean;
  sharePassword?: string;
}

/** What the server says about a shared document. */
export interface SharingState {
  isPublic: boolean;
  hasSharePassword: boolean;
  slug?: string;
}

/** The server's limit, in bytes. */
const PASSWORD_MAX_BYTES = 72;

export type SharePasswordProblem = 'empty' | 'edgeSpace' | 'tooLong';

export function sharePasswordProblem(password: string): SharePasswordProblem | null {
  if (!password) return 'empty';
  // Browsers trim these from a header value, which is how a visitor sends the password.
  if (/^[\t\n\r ]|[\t\n\r ]$/.test(password)) return 'edgeSpace';
  return new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES ? 'tooLong' : null;
}

/** Sets a password, or removes it with `''`, without changing who the document is open to. */
export function passwordSave({ isPublic }: { isPublic: boolean }, sharePassword: string): SharePatch {
  return { isPublic, sharePassword };
}

export interface ReadSharingSteps {
  /** A session the server can be asked with. */
  hasSession: () => boolean;
  /** An account, signed in or not at this moment. */
  hasAccount: () => boolean;
  fetch: () => Promise<StoredDocumentRecord>;
}

export async function readSharing({ hasSession, hasAccount, fetch }: ReadSharingSteps): Promise<SharingState> {
  // A guest who never reached the server has nothing there that could be public.
  if (!hasSession() && !hasAccount()) return { isPublic: false, hasSharePassword: false };
  const { isPublic, hasSharePassword, slug } = await fetch();
  return { isPublic, hasSharePassword: Boolean(hasSharePassword), slug };
}

export interface SendSharingSteps {
  hasSession: () => boolean;
  patch: (body: SharePatch) => Promise<StoredDocumentRecord>;
  /** Copies the answer of the server to the local mirror. */
  mirror: (doc: StoredDocumentRecord) => unknown;
}

export async function sendSharing(
  { isPublic, sharePassword }: SharePatch,
  { hasSession, patch, mirror }: SendSharingSteps,
): Promise<StoredDocumentRecord> {
  if (!hasSession()) throw new Error('No session to share with');
  const saved = await patch(sharePassword === undefined ? { isPublic } : { isPublic, sharePassword });
  mirror(saved);
  return saved;
}
