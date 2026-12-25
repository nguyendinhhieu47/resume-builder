/**
 * What a guest would keep in an account: what the server has of them, and what only this browser
 * holds. The sign-in and sign-up pages name it before they ask.
 */

import { getGuestWork } from './guest-handover';
import { listScopeKeys, readScopeJson } from './scope-storage';
import { getGuestScope, WORKSPACE_KEYS } from './storage';
import type { StoredDocumentSummary } from './types';

export interface GuestWork {
  cvs: number;
  letters: number;
  applications: number;
  /** Something without a count: a job description, a chat, the trash. */
  other: boolean;
}

/** Of a guest with a session. */
export interface GuestOnServer {
  id: string;
  documents: Pick<StoredDocumentSummary, 'docType' | 'slug'>[];
  applications: number;
}

const COUNTED: readonly string[] = [WORKSPACE_KEYS.applications, WORKSPACE_KEYS.activeDraft, WORKSPACE_KEYS.documents];
/** Not work: settings, and what the browser notes for itself. */
const NOT_WORK: readonly string[] = [
  WORKSPACE_KEYS.aiSettings,
  WORKSPACE_KEYS.applicationsDeleting,
  WORKSPACE_KEYS.applicationsDeleteHeld,
  WORKSPACE_KEYS.documentMoves,
];

export function countGuestWork(server: GuestOnServer | null): GuestWork {
  const scope = getGuestScope();
  const local = getGuestWork(server?.id ?? null);
  // Of a new document only the answer may have been lost: the server has it then.
  const slugs = new Set(server?.documents.map((doc) => doc.slug));
  const added = local.newDocuments.filter((doc) => !slugs.has(doc.slug));
  const documents = [...(server?.documents ?? []), ...added.filter((doc) => !doc.deletedAt)];

  const newLetter = `${WORKSPACE_KEYS.coverLetterDraft}:new:`;
  const keys = listScopeKeys(scope);
  const newLetters = keys.filter(
    (key) =>
      (key.startsWith(newLetter) || key === WORKSPACE_KEYS.coverLetterDraft) &&
      readScopeJson<{ pending?: boolean } | null>(scope, key, null)?.pending !== false
  );
  const isOther = (key: string) =>
    !COUNTED.includes(key) && !NOT_WORK.includes(key) && !key.startsWith(WORKSPACE_KEYS.coverLetterDraft);
  return {
    cvs: documents.filter((doc) => doc.docType !== 'cover_letter').length + (local.hasNewCvDraft ? 1 : 0),
    letters: documents.filter((doc) => doc.docType === 'cover_letter').length + newLetters.length,
    applications: (server?.applications ?? 0) + local.applications.length,
    other: added.some((doc) => doc.deletedAt) || keys.some(isOther),
  };
}
