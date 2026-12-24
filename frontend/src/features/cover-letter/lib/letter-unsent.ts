/**
 * Text of a letter that never reached the server, while the server's letter was changed by
 * somebody else since. The editor cannot join the two, so the person gets the server's letter and
 * is offered this one. It has its own place: editing the open letter replaces all other copies.
 */

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import { getLocalDocuments, upsertLocalDocument } from '@/lib/workspace/local-documents';
import { serverUpdatedAtOf } from '@/lib/workspace/local-edits';
import { toCoverLetterDetail } from '@/lib/workspace/seed-data';
import { documentScopedKey, WORKSPACE_KEYS, type WorkspaceScope } from '@/lib/workspace/storage';
import type { StoredDocumentRecord } from '@/lib/workspace/types';
import { readScopeJson, removeScopeKey, writeScopeRaw } from '@/lib/workspace/work-owner';

import { letterOf, pickStoredOrDraft, saysTheSame, type LetterDraft } from './letter-draft';
import { clearLetterDraft, writeLetterDraft } from './letter-draft-store';
import { createLetterWrites } from './letter-writes';

export interface UnsentLetter {
  /** Empty while there is no room for it in a place of its own. */
  id: string;
  createdAt: string;
  draft: LetterDraft;
  /** The browser stored it nowhere: it is gone when the page closes. */
  isOnlyOnPage?: boolean;
}

export interface OpenedLetter {
  letter: CoverLetterDetail;
  /** The letter holds this device's unsent text, which now has to be saved. */
  isRecovered: boolean;
  /** The server's `updatedAt` the letter is based on. */
  basedOn: string | undefined;
  /** The server's letter of that version, when it could be asked. */
  server?: CoverLetterDetail;
  /** To be offered instead. */
  unsent: UnsentLetter | null;
  /** The offered text that this one started from: not to be offered again. */
  chosenUnsentId?: string;
}

const keyOf = (documentId: string) => documentScopedKey(WORKSPACE_KEYS.letterUnsent, documentId);

function readAll(scope: WorkspaceScope, documentId: string): UnsentLetter[] {
  const all = readScopeJson<UnsentLetter[] | null>(scope, keyOf(documentId), null);
  return Array.isArray(all) ? all.filter((entry) => entry?.draft?.content?.sender) : [];
}

function writeAll(scope: WorkspaceScope, documentId: string, all: UnsentLetter[]): boolean {
  if (all.length > 0) return writeScopeRaw(scope, keyOf(documentId), JSON.stringify(all));
  removeScopeKey(scope, keyOf(documentId));
  return true;
}

/** The latest kept text that the person is not looking at already, nor has chosen before. */
const offerFor = (letter: CoverLetterDetail, kept: UnsentLetter[], chosenId?: string) =>
  kept.find((entry) => entry.id !== chosenId && !saysTheSame(entry.draft, letter)) ?? null;

/** Gives a text a place where editing the open letter cannot reach it; `null` when there is no room. */
export function keepUnsentLetter(
  scope: WorkspaceScope,
  documentId: string,
  draft: LetterDraft,
): UnsentLetter | null {
  const entry = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), draft };
  const others = readAll(scope, documentId).filter((other) => !saysTheSame(other.draft, draft));
  return writeAll(scope, documentId, [entry, ...others]) ? entry : null;
}

/** This device's last text that was not sent: the editor's draft or the repository's copy. */
function lastUnsent(
  draft: LetterDraft | null,
  local: StoredDocumentRecord | undefined,
): LetterDraft | null {
  if (!local) return draft;
  const basedOn = serverUpdatedAtOf(local) ?? undefined;
  const isDraftLater =
    draft && draft.pending !== false && Date.parse(draft.draftSavedAt ?? draft.updatedAt) >= Date.parse(local.updatedAt);
  return isDraftLater
    ? { ...draft, pending: true, basedOn: draft.basedOn ?? basedOn }
    : { ...toCoverLetterDetail(local), pending: true, draftSavedAt: local.updatedAt, basedOn };
}

/**
 * There is no room for the text in a place of its own, so it stays the letter's draft. That one
 * is not written over while the text is offered (see `storeDraft`); the repository's copy could be.
 * `false` when there is no room for that either.
 */
function keepAsDraft(scope: WorkspaceScope, stored: StoredDocumentRecord, unsent: LetterDraft): boolean {
  const { pendingWrites, chosenUnsentId, basedOn, cameFrom, draftSavedAt } = unsent;
  const info = { pending: true, savedAt: draftSavedAt, basedOn, cameFrom, pendingWrites, chosenUnsentId };
  const write = () => writeLetterDraft(scope, letterOf(unsent), stored.id, info);
  if (write()) return true;
  const local = getLocalDocuments(scope).find((doc) => doc.id === stored.id);
  if (!local?.localEdit) return false;
  upsertLocalDocument(stored, scope);
  if (write()) return true;
  upsertLocalDocument(local, scope);
  // This copy may hold the same text.
  const copy = getLocalDocuments(scope).find((doc) => doc.id === stored.id && doc.localEdit);
  return Boolean(copy && saysTheSame(toCoverLetterDetail(copy), unsent));
}

/** `stored` is what the repository gave; `draftId` is the id the draft was kept under. */
export function openStoredLetter(
  scope: WorkspaceScope,
  stored: StoredDocumentRecord,
  draftId: string,
  draft: LetterDraft | null,
): OpenedLetter {
  const letter = toCoverLetterDetail(stored);
  const own = draft && { ...draft, id: stored.id };
  const kept = readAll(scope, stored.id);
  const basedOn = serverUpdatedAtOf(stored) ?? undefined;
  const chosenUnsentId = own?.pending ? own.chosenUnsentId : undefined;

  if (stored.localEdit) {
    // The server is out of reach. Both copies are of this device, so the later one is right.
    const picked = pickStoredOrDraft(letter, own && { ...own, basedOn: undefined });
    return { ...picked, basedOn, chosenUnsentId, unsent: offerFor(picked.letter, kept, chosenUnsentId) };
  }

  const local = getLocalDocuments(scope).find((doc) => doc.id === stored.id && doc.localEdit);
  const last = lastUnsent(own, local);
  // A save of this device's own that landed without us knowing is not somebody else's change.
  const unsent = last && createLetterWrites(own?.pendingWrites).has(letter) ? { ...last, basedOn: letter.updatedAt } : last;
  const picked = pickStoredOrDraft(letter, unsent);
  if (picked.isRecovered) {
    const offer = offerFor(picked.letter, kept, chosenUnsentId);
    return { ...picked, basedOn, server: letter, chosenUnsentId, unsent: offer };
  }

  const isServersNow = (entry: UnsentLetter) => saysTheSame(entry.draft, letter);
  kept.filter(isServersNow).forEach((entry) => forgetUnsentLetter(scope, stored.id, entry.id));
  const entry = picked.unsent && keepUnsentLetter(scope, stored.id, picked.unsent);
  // What was made of the chosen text is saved now, or has just taken its place.
  if (chosenUnsentId && (entry || !picked.unsent)) forgetUnsentLetter(scope, stored.id, chosenUnsentId);
  if (picked.unsent && !entry) {
    const isOnlyOnPage = !keepAsDraft(scope, stored, picked.unsent);
    const unkept = { id: '', createdAt: '', draft: picked.unsent, isOnlyOnPage };
    return { letter, isRecovered: false, basedOn, server: letter, unsent: unkept };
  }
  // Nothing is unsent in the usual places any more.
  if (local) upsertLocalDocument(stored, scope);
  if (draft && (draft.pending || local)) clearLetterDraft(scope, draftId);
  const offer = entry ?? offerFor(letter, kept, chosenUnsentId);
  return { letter, isRecovered: false, basedOn, server: letter, unsent: offer };
}

/** The person chose this text and it is saved now. */
export function forgetUnsentLetter(scope: WorkspaceScope, documentId: string, id: string): void {
  const all = readAll(scope, documentId);
  if (all.some((entry) => entry.id === id)) {
    writeAll(scope, documentId, all.filter((entry) => entry.id !== id));
  }
}
