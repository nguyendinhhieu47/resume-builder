import type { StoredDocumentRecord } from '@/lib/workspace/types';

import { isEmailNotVerified, type EmailState } from '../../../lib/auth/email-confirmation.ts';

/**
 * Sharing is about who can read a CV, so nothing here goes through the local mirror first: the
 * repository changes only its copy when the server does not answer, which would show as private a
 * document that is still public.
 */

/** Only what is to change: a field that is left out stays as the server has it. */
export interface SharePatch {
  isPublic?: boolean;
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

/** Puts a document just read from the server in the place of the listed one. */
export function withServerDocument(listed: StoredDocumentRecord[], doc: StoredDocumentRecord): StoredDocumentRecord[] {
  return listed.map((item) => (item.id === doc.id ? { ...item, ...doc } : item));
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
  // Sending back what was not changed here would undo a change made elsewhere since it was read.
  const saved = await patch({
    ...(isPublic === undefined ? {} : { isPublic }),
    ...(sharePassword === undefined ? {} : { sharePassword }),
  });
  mirror(saved);
  return saved;
}

export type SharingFailure = { refusal: { emailThen: EmailState } } | { error: string };

/**
 * What a change that did not go through says. A refusal for want of a confirmed address is not an
 * error to show: the explanation under the switch says why and what to do.
 */
export function sharingFailure(failure: unknown, emailThen: EmailState, fallback: string): SharingFailure {
  if (isEmailNotVerified(failure)) return { refusal: { emailThen } };
  return { error: failure instanceof Error ? failure.message : fallback };
}
