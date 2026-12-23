/** A CV text field kind; decides which finding codes apply. */
export type LintField = 'bullet' | 'summary' | 'projectDescription' | 'educationBullet';

export type WritingFindingCode =
  | 'buzzword'
  | 'weakOpener'
  | 'firstPerson'
  | 'placeholder'
  | 'aiCliche'
  | 'tooLong';

/** `todo` marks honest gaps (placeholders) the user fills; it never counts as a mistake. */
export type WritingSeverity = 'warning' | 'info' | 'todo';

export interface WritingFinding {
  code: WritingFindingCode;
  severity: WritingSeverity;
  /** The matched text as it appears (NFC); for `tooLong`, the word count. */
  phrase: string;
  /** Set by `lintCvContent`, e.g. `experience[2].highlights[0]`. */
  path?: string;
  /** Entry id when the field belongs to a list entry. */
  itemId?: string;
}
