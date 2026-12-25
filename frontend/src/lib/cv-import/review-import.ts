/**
 * @file review-import.ts
 * @description Post-parse completeness check inspired by Reactive Resume's `review.ts`:
 * verifies which source lines landed cleanly in the structured CV schema and surfaces
 * any unplaced lines + missing contact status before creating the document.
 */

import type { CvContent } from '../../contracts/cv.contract.ts';
import { isDuration, readDates } from './date-range.ts';
import { withoutFieldLabel } from './field-labels.ts';
import { withoutLevel } from './parse-languages.ts';
import { plainText } from './text-lines.ts';

export interface ImportReview {
  notImported: string[];
  missingContact: boolean;
}

function normalizeForMatch(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/<[^<>]*>/g, ' ')
    .replace(/(^|\s)@(\w+)/g, '$1$2')
    .replace(/[^\p{L}\p{N}@+]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function collectStrings(value: unknown, into: string[] = []): string[] {
  if (typeof value === 'string') {
    into.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, into);
  } else if (value && typeof value === 'object') {
    for (const item of Object.values(value)) collectStrings(item, into);
  }
  return into;
}

/** What the field says itself: "Kế toán tại Sao Mai", "GPA: 3.4", "Diploma in Baking". */
const SAID_WORDS = new Set(['gpa', 'cgpa', 'at', 'in', 'tại', 'ngành', 'chuyên']);
/** The rows of a Japanese CV for coming and leaving. */
const JAPANESE_ROW_RE = /(?:入社|入職|入行|入学|退社|退職|退行|卒業|修了|中退)$|^(?:現在に至る|至現在)$/;

/** A period without its joint: "Hiện tại" and "đến" are not text of the CV but the end of a job that goes on. */
function withPlainDates(line: string): string {
  const dates = readDates(line);
  if (!dates?.isRange) return line;
  return [isDuration(dates.withoutDate) ? '' : dates.withoutDate, dates.startDate, dates.endDate].filter(Boolean).join(' ');
}

export function reviewImportedCv(
  content: CvContent,
  sourceLines?: readonly string[],
  /** `unplaced`: what the reader knows it has no place for. */
  options?: { unplaced?: readonly string[] }
): ImportReview {
  const missingContact =
    !content.personalInfo.fullName.trim() &&
    !content.personalInfo.email.trim() &&
    !(content.personalInfo.phone || '').trim();

  const unplaced = options?.unplaced?.filter((line) => line.trim()) ?? [];
  if (!sourceLines || sourceLines.length === 0) {
    return { notImported: unplaced, missingContact };
  }

  const allText = normalizeForMatch(collectStrings(content).join(' '));
  const allWords = new Set(allText.split(' '));
  // Chinese and Japanese have no spaces, and a word may have been cut from its neighbour.
  const isThere = (word: string) => allWords.has(word) || (/[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(word) && allText.includes(word));
  const languages = (content.languages ?? []).map(({ language }) => normalizeForMatch(language)).filter(Boolean);
  const isMissing = (line: string) => normalizeForMatch(line).split(' ').some((word) => word !== '' && !SAID_WORDS.has(word) && !isThere(word));
  const notImported: string[] = [];
  const seen = new Set<string>();

  for (const rawLine of sourceLines) {
    const line = rawLine.trim();
    const plain = withPlainDates(withoutFieldLabel(plainText(line))).replace(JAPANESE_ROW_RE, '');
    const normalized = normalizeForMatch(plain);
    if (!normalized || seen.has(normalized) || !isMissing(plain)) continue;
    if (languages.some((language) => normalized.includes(language)) && !isMissing(withoutLevel(plain))) continue;
    seen.add(normalized);
    notImported.push(line);
  }

  // A line that is listed whole already has them inside.
  const others = unplaced.filter((text) => !notImported.some((line) => line.includes(text)));
  return { notImported: [...notImported, ...others], missingContact };
}
