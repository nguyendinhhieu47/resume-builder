/**
 * The browser's own copy of a letter, written on every change so that a closed tab, a lost
 * connection or a refused save never costs text. Each letter has its own key, a new one too, so
 * that one letter's draft cannot overwrite another's.
 *
 * A document's draft stays after a save: the repository falls back to this device without saying
 * so, and the draft is then newer than the server's copy the next time the letter is opened.
 */

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import { WORKSPACE_KEYS, type WorkspaceScope } from '@/lib/workspace/storage';
import { listScopeKeys, readScopeJson, removeScopeKey, writeScopeRaw } from '@/lib/workspace/work-owner';

import { isNewLetterDraft, OLD_NEW_LETTER_ID, type LetterDraft } from './letter-draft';

const BASE_KEY = WORKSPACE_KEYS.coverLetterDraft;
const NEW_PREFIX = `${BASE_KEY}:new:`;
const keyOf = (documentId: string | undefined, letterId: string) =>
  documentId ? `${BASE_KEY}:${documentId}` : `${NEW_PREFIX}${letterId}`;
const read = (scope: WorkspaceScope, key: string) => readScopeJson<LetterDraft | null>(scope, key, null);

interface DraftInfo extends Pick<LetterDraft, 'basedOn' | 'cameFrom' | 'pendingWrites' | 'chosenUnsentId'> {
  pending: boolean;
  unreached?: boolean;
  savedAt?: string;
}

/** `false` when the browser did not keep it (storage full or blocked). */
export function writeLetterDraft(
  scope: WorkspaceScope,
  letter: CoverLetterDetail,
  documentId: string | undefined,
  { savedAt, ...info }: DraftInfo,
): boolean {
  const draft: LetterDraft = {
    ...letter,
    ...info,
    draftSavedAt: savedAt ?? new Date().toISOString(),
    ...(documentId ? null : { isNew: true }),
  };
  return writeScopeRaw(scope, keyOf(documentId, letter.id), JSON.stringify(draft));
}

/** `letterId` finds the draft of a letter that is not a document. */
export function clearLetterDraft(scope: WorkspaceScope, documentId: string | undefined, letterId = ''): void {
  removeScopeKey(scope, keyOf(documentId, letterId));
}

/** Every letter that was not a document had one key before, and in the old editor documents too. */
function moveOldDraft(scope: WorkspaceScope): void {
  const old = read(scope, BASE_KEY);
  if (!old?.id) return;
  const isNew = isNewLetterDraft(old);
  const draft = old.id === OLD_NEW_LETTER_ID ? { ...old, id: crypto.randomUUID(), isNew: true } : old;
  const key = keyOf(isNew ? undefined : draft.id, draft.id);
  if (read(scope, key) || writeScopeRaw(scope, key, JSON.stringify(draft))) removeScopeKey(scope, BASE_KEY);
}

export function readLetterDraft(
  scope: WorkspaceScope,
  documentId: string | undefined,
  letterId = '',
): LetterDraft | null {
  moveOldDraft(scope);
  return read(scope, keyOf(documentId, letterId));
}

/** The letters that are not documents yet, the last one typed first. */
export function readNewLetterDrafts(scope: WorkspaceScope): LetterDraft[] {
  moveOldDraft(scope);
  const time = (draft: LetterDraft) => Date.parse(draft.draftSavedAt ?? draft.updatedAt) || 0;
  return listScopeKeys(scope)
    .filter((key) => key.startsWith(NEW_PREFIX))
    .map((key) => read(scope, key))
    .filter((draft): draft is LetterDraft => isNewLetterDraft(draft))
    .sort((a, b) => time(b) - time(a));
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
    key.startsWith(`${BASE_KEY}:`) && !key.startsWith(NEW_PREFIX) && read(scope, key)?.cameFrom === letter.id;
  const savedKey = listScopeKeys(scope).find(isSavedAs);
  if (savedKey) return savedKey.slice(BASE_KEY.length + 1);
  // Dated when it was typed, so that a document saved after that still wins.
  if (!readLetterDraft(scope, documentId, letter.id)) {
    writeLetterDraft(scope, letter, documentId, { pending: true, savedAt: letter.updatedAt, basedOn });
  }
  return documentId;
}
