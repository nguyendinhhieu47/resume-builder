/**
 * The job post pasted for a letter, kept in its owner's part of this browser: buying credits, for
 * one, leaves the page. A letter that is not a document yet has it under its own id, by which a
 * new letter finds it again.
 */

import { createLateWrite } from '@/lib/late-write';
import { resolveMigratedDocumentId } from '@/lib/workspace/document-moves';
import { documentScopedKey, WORKSPACE_KEYS, type WorkspaceScope } from '@/lib/workspace/storage';
import { readScopeRaw, removeScopeKey } from '@/lib/workspace/scope-storage';
import { listScopeKeys, writeScopeRaw } from '@/lib/workspace/work-owner';

import type { LetterSession } from './letter-session';

const keyOf = (id: string) => documentScopedKey(WORKSPACE_KEYS.letterJobPost, id);
const NEW_PREFIX = keyOf('new:');

const keyOfLetter = (documentId: string | undefined, letterId: string) =>
  documentId ? keyOf(resolveMigratedDocumentId(documentId)) : NEW_PREFIX + letterId;

/** The new letters somebody pasted a job post for, without having changed the letter itself perhaps. */
export const lettersWithJobPost = (scope: WorkspaceScope): string[] =>
  listScopeKeys(scope)
    .filter((key) => key.startsWith(NEW_PREFIX))
    .map((key) => key.slice(NEW_PREFIX.length));

/** The letter has become the document `to`. */
export function moveJobPost(scope: WorkspaceScope, documentId: string | undefined, letterId: string, to: string): void {
  const from = keyOfLetter(documentId, letterId);
  const text = readScopeRaw(scope, from);
  if (text === null || from === keyOf(to)) return;
  // Remove first: a nearly full storage has no room for both copies.
  removeScopeKey(scope, from);
  if (!writeScopeRaw(scope, keyOf(to), text)) writeScopeRaw(scope, from, text);
}

type Letter = Pick<LetterSession, 'documentId' | 'letter' | 'owner'>;

/** Reads the job post of an open letter, and stores it whenever typing pauses. */
export function createJobPostKeeper(of: Letter) {
  // Asked every time: the letter can become a document while the text waits.
  const key = () => keyOfLetter(of.documentId, of.letter.id);
  const text = readScopeRaw(of.owner.scope(), key()) ?? '';
  let latest = text;
  let isEnded = false;
  const later = createLateWrite(() => {
    if (latest === '') removeScopeKey(of.owner.scope(), key());
    else writeScopeRaw(of.owner.scope(), key(), latest);
  });
  return {
    /** What was stored when the letter was opened. */
    text,
    change(next: string): void {
      if (isEnded) return;
      latest = next;
      later.schedule();
    },
    flush: later.flush,
    /** The workspace was cleared: nothing may be written any more. */
    end(): void {
      isEnded = true;
      later.cancel();
    },
  };
}
