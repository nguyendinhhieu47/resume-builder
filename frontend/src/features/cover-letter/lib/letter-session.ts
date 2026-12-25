/** One opened letter, and what is true about it outside React. */

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import type { StoredDocumentRecord } from '@/lib/workspace/types';
import { goesWithTab } from '@/lib/workspace/tab-only';
import { createWorkOwner, type WorkOwner } from '@/lib/workspace/work-owner';

import type { LetterDraft } from './letter-draft';
import { readLetterDraft, writeLetterDraft } from './letter-draft-store';
import type { LetterSaver } from './letter-persistence';
import type { SaveProblem } from './letter-requests';
import { keepUnsentLetter, type UnsentLetter } from './letter-unsent';
import type { LetterWrites } from './letter-writes';

export type LetterSaveState = 'new' | 'saving' | 'saved' | 'local' | SaveProblem;

export interface LetterSession {
  /** The id in the URL and of the browser's draft; none for a letter that is not a document. */
  documentId: string | undefined;
  letter: CoverLetterDetail;
  /** The letter's id before it was saved as the present document. */
  cameFrom: string | undefined;
  /** Whose letter it is: only they may save it, and its draft stays with them. */
  owner: WorkOwner;
  /** The document's `updatedAt` when it was last read or saved. */
  basedOn: string | undefined;
  /** What was sent of it. */
  writes: LetterWrites;
  /** This device's other, unsent text that was opened in place of the letter: kept until it is saved. */
  chosenUnsentId?: string;
  /** An offered text whose only copy is the draft of this letter: nothing may be written over it. */
  unkept?: UnsentLetter;
  saver: LetterSaver<CoverLetterDetail, StoredDocumentRecord>;
  /** For a tab that is shown again: takes the letter another one saved meanwhile. */
  refresh: () => Promise<void>;
  /** Whether the browser holds the current text. */
  isDraftKept: boolean;
  /** The save problem the user was told about. */
  toldProblem: SaveProblem | null;
  /** The snackbar that said it. */
  problemId?: string;
  /** On the way to the sign-in page, which needs no reminder. */
  isSigningIn: boolean;
  /** False once another letter or page has taken over; saving may still finish. */
  isOpen: boolean;
  snackbarIds: string[];
}

export const letterHref = (documentId: string | undefined) =>
  documentId ? `/cover-letter-builder?id=${encodeURIComponent(documentId)}` : '/cover-letter-builder';
export const signInHref = (documentId: string | undefined) =>
  `/login?redirectTo=${encodeURIComponent(letterHref(documentId))}`;

const draftInfo = ({ basedOn, cameFrom, writes, chosenUnsentId }: LetterSession) => ({
  basedOn,
  cameFrom,
  chosenUnsentId,
  pendingWrites: writes.list(),
});

/** Writes the open text down as the letter's draft, unless that would cost an offered text. */
export function storeDraft(of: LetterSession, state: { pending: boolean; savedAt?: string }): void {
  if (of.unkept && of.documentId) {
    // There may be room by now.
    const kept = keepUnsentLetter(of.owner.scope(), of.documentId, of.unkept.draft);
    of.isDraftKept = false;
    if (!kept) return;
    // The same object is offered on the page, which then knows its id.
    Object.assign(of.unkept, kept, { isOnlyOnPage: false });
    of.unkept = undefined;
  }
  of.isDraftKept = writeLetterDraft(of.owner.scope(), of.letter, of.documentId, {
    ...draftInfo(of),
    unreached: of.saver.isUnreached(),
    ...state,
  });
}

/** Keeps the unsaved text in this browser. */
export const keepDraft = (of: LetterSession): void => storeDraft(of, { pending: true });

/** The unsaved text as a draft, whether or not the browser holds one. */
export const draftOf = (of: LetterSession): LetterDraft => ({
  ...of.letter,
  ...draftInfo(of),
  pending: true,
  draftSavedAt: new Date().toISOString(),
});

/** Letters that were left with something unsaved: the newest text may be in none of the copies. */
const left = new Set<LetterSession>();

export function leaveLetter(of: LetterSession): void {
  if (of.saver.hasUnsaved()) left.add(of);
}
export const forgetLeft = (of: LetterSession): void => void left.delete(of);

/** The letter is opened again: from now on only the new session saves it. */
export function takeOverLetter(documentIds: string[], owner: WorkOwner): LetterDraft | null {
  for (const of of left) {
    const isSame = of.documentId !== undefined && documentIds.includes(of.documentId);
    if (!isSame || of.owner.access() !== 'open' || of.owner.scope().prefix !== owner.scope().prefix) continue;
    of.saver.stop();
    left.delete(of);
    return draftOf(of);
  }
  return null;
}

/** A guest's drafts can be removed from this browser once an account is signed in. */
export const isTextKept = ({ isDraftKept, owner }: LetterSession) =>
  isDraftKept && !(owner.isGuest && owner.access() !== 'open');

/** Whether closing the page would lose text: the letter's own, or one that is offered. */
export const isOnlyOnPage = (of: LetterSession): boolean =>
  Boolean(of.unkept?.isOnlyOnPage) ||
  (of.saver.hasUnsaved() && !isTextKept(of)) ||
  goesWithTab(of.owner, of.saver.isUnreached());

type Identity = Pick<LetterSession, 'letter'> & { cameFrom?: string };

/** Also when one of the two was opened before the letter became a document. */
export function isSameLetter(a: Identity, b: Identity): boolean {
  return a.letter.id === b.letter.id || a.cameFrom === b.letter.id || b.cameFrom === a.letter.id;
}

export interface MissingLetter {
  /** The copy this browser still has. */
  draft: LetterDraft | null;
  /** Whose copy it is. */
  owner: WorkOwner;
  /** Only when there is no copy: a guest who signs in could lose it. */
  signInHref: string | undefined;
}

/** What can be offered when the letter itself cannot be read. */
export function missingLetter(documentId: string): MissingLetter {
  const owner = createWorkOwner();
  const draft = readLetterDraft(owner.scope(), documentId);
  const isSignedIn = !owner.isGuest && owner.access() === 'open';
  return { draft, owner, signInHref: draft || isSignedIn ? undefined : signInHref(documentId) };
}
