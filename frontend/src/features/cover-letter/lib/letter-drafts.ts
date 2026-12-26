/**
 * The drafts the AI is asked for, one per letter and person, outside React: a draft takes a while
 * and a credit, and the letter may be closed, or reloaded because another device changed it,
 * before it is there. It is then offered when the letter is open again, and never written into a
 * letter unasked.
 */

import type { AiAnswer, AiFailure } from '@/features/ai-credits';
// The tests run this file in plain Node, which cannot load the components of the barrel.
// eslint-disable-next-line boundaries/dependencies
import { isTemplate } from '@/features/ai-credits/lib/ai-provider';
import { resolveMigratedDocumentId } from '@/lib/workspace/document-moves';
import { registerWorkspaceCleanupHook } from '@/lib/workspace/storage';
import { isSamePerson, type WorkOwner } from '@/lib/workspace/work-owner';

import { readDraft, type LetterAnswer, type LetterDraft } from './letter-ai';
import type { LetterSession } from './letter-session';

type Letter = Pick<LetterSession, 'documentId' | 'letter' | 'cameFrom' | 'owner' | 'isOpen'>;

export interface DraftEntry {
  isRunning: boolean;
  /** Written while nobody who had asked was looking: to be offered. */
  draft?: LetterDraft;
  /** Why the last try came to nothing. */
  failure?: AiFailure;
  /** It came to nothing while the letter was closed, and has not been shown yet. */
  isUnseen?: boolean;
}

/** For the letter that is still open; the templates answer where there is no AI. */
export type DraftOutcome = { kind: 'draft'; draft: LetterDraft } | { kind: 'template' } | { kind: 'failed' };

interface StoredDraft {
  /** As the letter was opened when it was asked; a later save still gives it its new id. */
  of: Letter;
  entry: DraftEntry;
}

const idsOf = ({ documentId, letter, cameFrom }: Letter) =>
  [documentId, letter.id, cameFrom].filter((id) => id !== undefined).map(resolveMigratedDocumentId);

function isSame(one: Letter, other: Letter): boolean {
  const ids = idsOf(other);
  return idsOf(one).some((id) => ids.includes(id)) && isSamePerson(one.owner, other.owner);
}

const isDone = ({ isRunning, draft, failure }: DraftEntry) => !isRunning && !draft && !failure;

export function createLetterDrafts() {
  let all: readonly StoredDraft[] = [];
  const listeners = new Set<() => void>();

  const find = (letter: Letter) => all.find(({ of }) => isSame(of, letter));
  /** Puts `next` in place of `before`; returns null when that one is gone, cleared or asked again. */
  const replace = (before: StoredDraft | undefined, next: StoredDraft): StoredDraft | null => {
    if (before && !all.includes(before)) return null;
    all = [...all.filter((item) => item !== before), ...(isDone(next.entry) ? [] : [next])];
    listeners.forEach((listener) => listener());
    return next;
  };
  const patch = (letter: Letter, change: Partial<DraftEntry>) => {
    const stored = find(letter);
    if (stored) replace(stored, { ...stored, entry: { ...stored.entry, ...change } });
  };

  return {
    get: (letter: Letter): DraftEntry | undefined => find(letter)?.entry,
    /**
     * Asks once at a time for a letter. Resolves to null when the letter that asked is not open
     * any more: what came of it waits here then. `ask` never rejects.
     */
    async run(letter: Letter, ask: () => Promise<AiAnswer<LetterAnswer>>): Promise<DraftOutcome | null> {
      const before = find(letter);
      if (before?.entry.isRunning) return null;
      // An offered draft stays until there is a newer one.
      const offered = before?.entry.draft && { draft: before.entry.draft };
      const running = replace(before, { of: letter, entry: { isRunning: true, ...offered } });
      const answer = await ask();
      if (!running || !all.includes(running)) return null;
      const settle = (entry: Omit<DraftEntry, 'isRunning'>) =>
        replace(running, { of: letter, entry: { isRunning: false, ...entry } });
      const { isOpen } = letter;

      if (answer.ok && isTemplate(answer.data)) {
        settle({ ...offered });
        return isOpen ? { kind: 'template' } : null;
      }
      const draft = readDraft(answer);
      if (draft) {
        settle(isOpen ? {} : { draft });
        return isOpen ? { kind: 'draft', draft } : null;
      }
      if (!answer.ok) {
        const { failure, later } = answer;
        settle({ failure, isUnseen: !isOpen, ...offered });
        // Unless something else was asked meanwhile.
        void later?.then((credit) => {
          if (find(letter)?.entry.failure === failure) patch(letter, { failure: { ...failure, credit } });
        });
      } else settle({ ...offered });
      return isOpen ? { kind: 'failed' } : null;
    },
    /** The person wants the offered draft: it is not offered again. */
    take(letter: Letter): LetterDraft | undefined {
      const draft = find(letter)?.entry.draft;
      if (draft) patch(letter, { draft: undefined });
      return draft;
    },
    /** The failure is on screen. */
    see(letter: Letter): void {
      if (find(letter)?.entry.isUnseen) patch(letter, { isUnseen: false });
    },
    forgetFailure(letter: Letter): void {
      if (find(letter)?.entry.failure) patch(letter, { failure: undefined, isUnseen: undefined });
    },
    /** The letters of this person that are not documents, and have a draft on its way or waiting. */
    newLetters: (owner: WorkOwner): string[] =>
      all.filter(({ of }) => !of.documentId && isSamePerson(of.owner, owner)).map(({ of }) => of.letter.id),
    /** Forgets the drafts of these people, answers still on their way included. */
    clear(isGone: (owner: WorkOwner) => boolean = () => true): void {
      all = all.filter(({ of }) => !isGone(of.owner));
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export const letterDrafts = createLetterDrafts();
// Signing out clears the workspace, and the drafts with it. An account that waits for its author
// to sign in again is not the guest's.
registerWorkspaceCleanupHook((whose) => letterDrafts.clear((owner) => whose === 'everyone' || owner.isGuest));
