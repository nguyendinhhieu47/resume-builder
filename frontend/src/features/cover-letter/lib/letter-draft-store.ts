/**
 * The browser's own copy of a letter, written on every change so that a closed tab, a lost
 * connection or a refused save never costs text. A new letter has one key; each document has its
 * own, so that one letter's draft cannot overwrite another's.
 *
 * A document's draft stays after a save: the repository falls back to this device without saying
 * so, and the draft is then newer than the server's copy the next time the letter is opened.
 */

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import { WORKSPACE_KEYS, type WorkspaceScope } from '@/lib/workspace/storage';
import { readScopeJson, removeScopeKey, writeScopeRaw } from '@/lib/workspace/work-owner';

import { isNewLetterDraft, type LetterDraft } from './letter-draft';

const NEW_LETTER_KEY = WORKSPACE_KEYS.coverLetterDraft;
const keyOf = (documentId: string | undefined) =>
  documentId ? `${NEW_LETTER_KEY}:${documentId}` : NEW_LETTER_KEY;
const read = (scope: WorkspaceScope, key: string) => readScopeJson<LetterDraft | null>(scope, key, null);

/** `false` when the browser did not keep it (storage full or blocked). */
export function writeLetterDraft(
  scope: WorkspaceScope,
  letter: CoverLetterDetail,
  documentId: string | undefined,
  { pending, savedAt, basedOn }: { pending: boolean; savedAt?: string; basedOn?: string },
): boolean {
  const draft: LetterDraft = {
    ...letter,
    pending,
    basedOn,
    draftSavedAt: savedAt ?? new Date().toISOString(),
    ...(documentId ? null : { isNew: true }),
  };
  return writeScopeRaw(scope, keyOf(documentId), JSON.stringify(draft));
}

export function clearLetterDraft(scope: WorkspaceScope, documentId: string | undefined): void {
  removeScopeKey(scope, keyOf(documentId));
}

/** The old editor kept every letter under the new letter's key; such a draft moves to its own. */
function moveOldDocumentDraft(scope: WorkspaceScope): void {
  const draft = read(scope, NEW_LETTER_KEY);
  if (!draft?.id || isNewLetterDraft(draft)) return;
  const key = keyOf(draft.id);
  if (read(scope, key) || writeScopeRaw(scope, key, JSON.stringify(draft))) removeScopeKey(scope, NEW_LETTER_KEY);
}

export function readLetterDraft(scope: WorkspaceScope, documentId: string | undefined): LetterDraft | null {
  moveOldDocumentDraft(scope);
  const draft = read(scope, keyOf(documentId));
  if (documentId) return draft;
  return isNewLetterDraft(draft) ? draft : null;
}
