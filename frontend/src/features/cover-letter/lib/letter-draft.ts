/** Chooses between the stored copy of a letter and the draft this browser kept of it. */

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';

export type LetterDraft = CoverLetterDetail & {
  /** When the draft was typed, or the document's `updatedAt` once it was saved. */
  draftSavedAt?: string;
  /** Typed but not saved. Drafts of the old editor do not say. */
  pending?: boolean;
  /** Not a document yet. */
  isNew?: boolean;
  /** The document's `updatedAt` that these edits started from. */
  basedOn?: string;
  /** The id this letter had before it was saved as the present document. */
  cameFrom?: string;
};

export function letterOf(draft: LetterDraft): CoverLetterDetail {
  const letter = { ...draft };
  for (const key of ['draftSavedAt', 'pending', 'isNew', 'basedOn', 'cameFrom'] as const) delete letter[key];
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

function saysTheSame(a: CoverLetterDetail, b: CoverLetterDetail): boolean {
  return a.title === b.title && sameJson(a.designConfig, b.designConfig) && sameJson(a.content, b.content);
}

/**
 * The draft wins when it is of the same letter, different, and newer; it then has to be saved.
 * Unsaved edits of the very version that is stored are newer whatever this device's clock says.
 */
export function pickStoredOrDraft(
  stored: CoverLetterDetail,
  draft: LetterDraft | null,
): { letter: CoverLetterDetail; isRecovered: boolean } {
  const useStored = { letter: stored, isRecovered: false };
  if (!draft?.content?.sender || draft.id !== stored.id) return useStored;
  // A date that cannot be read compares as false: the stored copy wins.
  const storedAt = Date.parse(stored.updatedAt);
  const isNewer =
    Date.parse(draft.draftSavedAt ?? draft.updatedAt) > storedAt ||
    (draft.pending === true && Date.parse(draft.basedOn ?? '') === storedAt);
  if (!isNewer || saysTheSame(stored, draft)) return useStored;
  return {
    letter: { ...stored, title: draft.title, designConfig: draft.designConfig, content: draft.content },
    isRecovered: true,
  };
}
