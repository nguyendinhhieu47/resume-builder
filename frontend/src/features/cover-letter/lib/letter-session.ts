/** One opened letter, and what is true about it outside React. */

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import { createWorkOwner, type WorkOwner } from '@/lib/workspace/work-owner';

import type { LetterDraft } from './letter-draft';
import { readLetterDraft, writeLetterDraft } from './letter-draft-store';
import type { LetterSaver } from './letter-persistence';
import type { SaveProblem } from './letter-requests';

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
  /** This device's other, unsent text that was opened in place of the letter: kept until it is saved. */
  chosenUnsentId?: string;
  saver: LetterSaver<CoverLetterDetail>;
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

/** Keeps the unsaved text in this browser. */
export function keepDraft(of: LetterSession): void {
  of.isDraftKept = writeLetterDraft(of.owner.scope(), of.letter, of.documentId, {
    pending: true,
    basedOn: of.basedOn,
    cameFrom: of.cameFrom,
  });
}

/** A guest's drafts are removed from this browser once an account is signed in. */
export const isTextKept = ({ isDraftKept, owner }: LetterSession) =>
  isDraftKept && !(owner.isGuest && owner.access() === 'other-account');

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
  /** Only when there is no copy: signing in as a guest would take the copy away. */
  signInHref: string | undefined;
}

/** What can be offered when the letter itself cannot be read. */
export function missingLetter(documentId: string): MissingLetter {
  const owner = createWorkOwner();
  const draft = readLetterDraft(owner.scope(), documentId);
  return { draft, owner, signInHref: owner.isGuest && !draft ? signInHref(documentId) : undefined };
}
