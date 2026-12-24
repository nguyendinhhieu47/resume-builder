/**
 * The browser's own copy of a letter, written on every change so that a closed tab, a lost
 * connection or a refused save never costs text. A new letter has one key; each document has its
 * own, so that one letter's draft cannot overwrite another's.
 *
 * A document's draft stays after a save: the repository falls back to this device without saying
 * so, and the draft is then newer than the server's copy the next time the letter is opened.
 */

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import { readScopedJson, readScopedRaw, removeScopedKey, WORKSPACE_KEYS, writeScopedRaw } from '@/lib/workspace-store';

import { isNewLetterDraft, type LetterDraft } from './letter-draft';

const NEW_LETTER_KEY = WORKSPACE_KEYS.coverLetterDraft;
const keyOf = (documentId: string | undefined) =>
  documentId ? `${NEW_LETTER_KEY}:${documentId}` : NEW_LETTER_KEY;
const read = (key: string) => readScopedJson<LetterDraft | null>(key, null);

/** `false` when the browser did not keep it (storage full or blocked). */
export function writeLetterDraft(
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
  const raw = JSON.stringify(draft);
  writeScopedRaw(keyOf(documentId), raw);
  return readScopedRaw(keyOf(documentId)) === raw;
}

export function clearLetterDraft(documentId: string | undefined): void {
  removeScopedKey(keyOf(documentId));
}

/** The old editor kept every letter under the new letter's key; such a draft moves to its own. */
function moveOldDocumentDraft(): void {
  const draft = read(NEW_LETTER_KEY);
  if (!draft?.id || isNewLetterDraft(draft)) return;
  if (!readScopedRaw(keyOf(draft.id))) writeScopedRaw(keyOf(draft.id), JSON.stringify(draft));
  if (readScopedRaw(keyOf(draft.id))) removeScopedKey(NEW_LETTER_KEY);
}

export function readLetterDraft(documentId: string | undefined): LetterDraft | null {
  moveOldDocumentDraft();
  const draft = read(keyOf(documentId));
  if (documentId) return draft;
  return isNewLetterDraft(draft) ? draft : null;
}
