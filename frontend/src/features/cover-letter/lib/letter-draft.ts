/** Chooses between the stored copy of a letter and the draft this browser kept of it. */

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import { completeLetterContent } from '../../../lib/workspace/complete-content.ts';

export type LetterDraft = CoverLetterDetail & {
  /** When the draft was typed, or the document's `updatedAt` once it was saved. */
  draftSavedAt?: string;
  /** Typed but not saved. Drafts of the old editor do not say. */
  pending?: boolean;
  /** A save of it, or of an earlier text, did not reach the server. */
  unreached?: boolean;
  /** Not a document yet. */
  isNew?: boolean;
  /** The document's `updatedAt` that these edits started from. */
  basedOn?: string;
  /** The id this letter had before it was saved as the present document. */
  cameFrom?: string;
  /** Texts that were sent without an answer, see `letter-writes.ts`. */
  pendingWrites?: string[];
  /** The offered text these edits started from. */
  chosenUnsentId?: string;
};

const DRAFT_KEYS = [
  'draftSavedAt',
  'pending',
  'unreached',
  'isNew',
  'basedOn',
  'cameFrom',
  'pendingWrites',
  'chosenUnsentId',
] as const;

export function letterOf(draft: LetterDraft): CoverLetterDetail {
  const letter = { ...draft };
  for (const key of DRAFT_KEYS) delete letter[key];
  return letter;
}

/** The id the old editor gave every letter that was not a document. */
export const OLD_NEW_LETTER_ID = '00000000-0000-0000-0000-000000000099';

export function isNewLetterDraft(draft: LetterDraft | null): boolean {
  return Boolean(draft?.content?.sender) && (draft?.isNew === true || draft?.id === OLD_NEW_LETTER_ID);
}

/** The database returns the keys of an object in its own order. */
function sameJson(a: unknown, b: unknown): boolean {
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return (a ?? null) === (b ?? null);
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((key) => sameJson(x[key], y[key]));
}

/** An empty field that one of the two leaves out makes no difference. */
export function saysTheSame(a: CoverLetterDetail, b: CoverLetterDetail): boolean {
  const content = (letter: CoverLetterDetail) => completeLetterContent(letter.content);
  return a.title === b.title && sameJson(a.designConfig, b.designConfig) && sameJson(content(a), content(b));
}

/** The stored letter with the text of a draft; everything else stays the server's. */
export function withTextOf(stored: CoverLetterDetail, draft: LetterDraft): CoverLetterDetail {
  return { ...stored, title: draft.title, designConfig: draft.designConfig, content: draft.content };
}

/**
 * The draft wins when it is of the same letter, different, and nobody changed the letter since:
 * unsaved edits say which version they started from, and clocks do not matter then. Without that
 * the newer one wins. A draft that wins has to be saved. Unsaved edits that do not win are
 * returned as `unsent`: they exist nowhere else.
 */
export function pickStoredOrDraft(
  stored: CoverLetterDetail,
  draft: LetterDraft | null,
): { letter: CoverLetterDetail; isRecovered: boolean; unsent: LetterDraft | null } {
  const useStored = { letter: stored, isRecovered: false, unsent: null };
  if (!draft?.content?.sender || draft.id !== stored.id || saysTheSame(stored, draft)) return useStored;
  // A date that cannot be read compares as false: the stored copy wins.
  const storedAt = Date.parse(stored.updatedAt);
  const isPending = draft.pending === true;
  const wins =
    isPending && draft.basedOn
      ? Date.parse(draft.basedOn) === storedAt
      : Date.parse(draft.draftSavedAt ?? draft.updatedAt) > storedAt;
  if (!wins) return { ...useStored, unsent: isPending ? draft : null };
  return { letter: withTextOf(stored, draft), isRecovered: true, unsent: null };
}
