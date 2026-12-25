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

/** Fields that hold nothing the CV prints as written. */
const NOT_TEXT = new Set(['id', 'avatar', 'category', 'proficiency', 'fluency']);

/** Everything the CV says: no field names, no hidden entries, no photo, no codes. */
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
