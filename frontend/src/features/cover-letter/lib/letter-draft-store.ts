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
import { listScopeKeys, readScopeJson, removeScopeKey, writeScopeRaw } from '@/lib/workspace/work-owner';

import { isNewLetterDraft, OLD_NEW_LETTER_ID, type LetterDraft } from './letter-draft';

const NEW_LETTER_KEY = WORKSPACE_KEYS.coverLetterDraft;
const keyOf = (documentId: string | undefined) =>
  documentId ? `${NEW_LETTER_KEY}:${documentId}` : NEW_LETTER_KEY;
const read = (scope: WorkspaceScope, key: string) => readScopeJson<LetterDraft | null>(scope, key, null);

interface DraftInfo {
  pending: boolean;
  savedAt?: string;
  basedOn?: string;
  cameFrom?: string;
}

/** `false` when the browser did not keep it (storage full or blocked). */
export function writeLetterDraft(
  scope: WorkspaceScope,
  letter: CoverLetterDetail,
  documentId: string | undefined,
  { pending, savedAt, basedOn, cameFrom }: DraftInfo,
): boolean {
  const draft: LetterDraft = {
    ...letter,
    pending,
    basedOn,
    cameFrom,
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
  if (!draft || !isNewLetterDraft(draft)) return null;
  return draft.id === OLD_NEW_LETTER_ID ? { ...draft, id: crypto.randomUUID() } : draft;
}

/**
 * For a letter that was closed unsaved: brings its text back if something cleared the draft away.
 * A draft that is there is this text or a newer one, and stays. Returns the document to open,
 * which is another one if the letter was opened again and saved meanwhile.
 */
export function restoreLetterDraft(
  scope: WorkspaceScope,
  letter: CoverLetterDetail,
  documentId: string | undefined,
  basedOn: string | undefined,
): string | undefined {
  const isSavedAs = (key: string) =>
    key.startsWith(`${NEW_LETTER_KEY}:`) && read(scope, key)?.cameFrom === letter.id;
  const savedKey = listScopeKeys(scope).find(isSavedAs);
  if (savedKey) return savedKey.slice(NEW_LETTER_KEY.length + 1);
  // Dated when it was typed, so that a document saved after that still wins.
  if (!readLetterDraft(scope, documentId)) {
    writeLetterDraft(scope, letter, documentId, { pending: true, savedAt: letter.updatedAt, basedOn });
  }
  return documentId;
}
