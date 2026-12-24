/**
 * @file jd-keywords.ts
 * @description Finding a job description's keywords in a CV, and what there is to say about it.
 */

import type { CvContent } from '@/contracts/cv.contract';
import { atsScoreStatus, type StatusRole } from '../../../lib/status-role.ts';
import type { AtsEvaluationResult } from './ats-evaluator.ts';

/** A post is compared only when it is longer than this. */
export const MIN_JD_CHARS = 20;
/** The most keywords taken from one post. */
export const MAX_JD_KEYWORDS = 18;

/** A letter, accent or digit that would make a Latin term part of a longer word. */
const WORD = '[\\p{Script=Latin}\\p{M}\\p{N}]';
const CJK = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Capitalised words and acronyms, whole: `Tuy` is not taken from `Tuyển`. */
export const CAPITALISED_WORD = new RegExp(`(?<!${WORD})[A-Z][A-Za-z0-9+&/.-]{2,18}(?!${WORD})`, 'gu');
export const LOWERCASE_WORD = new RegExp(`(?<!${WORD})[a-z0-9+#.-]{5,20}(?!${WORD})`, 'gu');

/** Whether the text has the term as a word of its own; singular and plural are the same word. */
export function containsTerm(text: string, term: string): boolean {
  if (CJK.test(term)) return text.toLowerCase().includes(term.toLowerCase());
  const singular = term.length > 3 && /[^s]s$/i.test(term) ? term.slice(0, -1) : term;
  return new RegExp(`(?<!${WORD})${escapeRegExp(singular)}(?:e?s)?(?!${WORD})`, 'iu').test(text);
}

/** The term as the post spells it: `gRPC`, not `grpc`. */
export function asWrittenInJd(jd: string, term: string): string {
  const boundary = CJK.test(term) ? ['', ''] : [`(?<!${WORD})`, `(?!${WORD})`];
  const found = new RegExp(`${boundary[0]}${escapeRegExp(term)}${boundary[1]}`, 'iu').exec(jd.normalize('NFC'));
  return found ? found[0] : term;
}

/** Fields that hold no words of the CV. */
const NOT_TEXT = new Set(['id', 'avatar']);

/** Everything the CV says: no field names, no hidden entries, no photo. */
export function cvText(content: CvContent): string {
  const texts: string[] = [];
  const collect = (value: unknown) => {
    if (typeof value === 'string') texts.push(value);
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === 'object' && !(value as { hidden?: boolean }).hidden) {
      Object.entries(value).forEach(([key, field]) => {
        if (!NOT_TEXT.has(key)) collect(field);
      });
    }
  };
  collect(content);
  return texts.join('\n').normalize('NFC');
}

export type JdMatch =
  | { state: 'empty' | 'short' | 'noKeywords' }
  | {
      state: 'matched';
      matched: string[];
      missing: string[];
      total: number;
      /** Matched keywords, in percent. */
      rate: number;
      status: StatusRole;
      /** The post may have more keywords than are compared. */
      isCapped: boolean;
    };

export function jdMatch(
  jd: string,
  { matchedKeywords, missingKeywords }: Pick<AtsEvaluationResult, 'matchedKeywords' | 'missingKeywords'>,
): JdMatch {
  const length = jd.trim().length;
  if (length === 0) return { state: 'empty' };
  if (length <= MIN_JD_CHARS) return { state: 'short' };
  const total = matchedKeywords.length + missingKeywords.length;
  if (total === 0) return { state: 'noKeywords' };
  const rate = Math.round((matchedKeywords.length / total) * 100);
  return {
    state: 'matched',
    matched: matchedKeywords,
    missing: missingKeywords,
    total,
    rate,
    status: atsScoreStatus(rate),
    isCapped: total >= MAX_JD_KEYWORDS,
  };
}
