/**
 * @file review-import.ts
 * @description Post-parse completeness check inspired by Reactive Resume's `review.ts`:
 * verifies which source lines landed cleanly in the structured CV schema and surfaces
 * any unplaced lines + missing contact status before creating the document.
 */

import type { CvContent } from '../../contracts/cv.contract.ts';
import { isDuration, readDates } from './date-range.ts';
import { withoutFieldLabel } from './field-labels.ts';
import { isPageChromeLine } from './pdf-layout.ts';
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

function buildContentGroups(content: CvContent): Array<{ text: string; words: Set<string> }> {
  const rawGroups: string[] = [
    collectStrings({ personalInfo: content.personalInfo, profiles: content.profiles }).join(' '),
  ];

  const collections = [
    content.experience,
    content.education,
    content.skills,
    content.projects,
    content.languages || [],
    content.certifications || [],
    content.awards || [],
    content.volunteer || [],
    content.interests || [],
    content.references || [],
  ];

  for (const list of collections) {
    for (const entry of list) {
      rawGroups.push(collectStrings(entry).join(' '));
    }
  }

  return rawGroups
    .map((raw) => normalizeForMatch(raw))
    .filter(Boolean)
    .map((text) => ({ text, words: new Set(text.split(' ')) }));
}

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

  const groups = buildContentGroups(content);
  const allText = groups.map((g) => g.text).join(' ');
  const allWords = new Set(allText.split(' '));
  const notImported: string[] = [];
  const seen = new Set<string>();

  for (const rawLine of sourceLines) {
    const trimmed = rawLine.trim();
    if (!trimmed || isPageChromeLine(trimmed)) continue;

    const normalized = normalizeForMatch(withPlainDates(withoutFieldLabel(plainText(trimmed))));
    if (!normalized || seen.has(normalized)) continue;
    if (allText.includes(normalized)) continue;

    const tokens = normalized.split(' ').filter(Boolean);
    const contentWords = tokens.filter((w) => w.length >= 3 && /\p{L}/u.test(w));
    const numbers = tokens.filter((w) => /\p{N}/u.test(w));

    // Short standalone section headings are skipped unless they carry an unplaced number (e.g. a date)
    if (contentWords.length < 2 && numbers.every((n) => allWords.has(n))) {
      continue;
    }

    const placedInGroup = groups.some((group) => {
      if (!numbers.every((n) => group.words.has(n))) return false;
      if (contentWords.length === 0) return true;
      const hits = contentWords.filter((w) => group.words.has(w)).length;
      return hits / contentWords.length >= 0.6;
    });

    if (placedInGroup) continue;

    // Also allow lines split across adjacent items (e.g. inline language pairs or multi-column rows)
    if (contentWords.length > 0 && numbers.every((n) => allWords.has(n))) {
      const globalHits = contentWords.filter((w) => allWords.has(w)).length;
      if (globalHits / contentWords.length >= 0.75) continue;
    }

    seen.add(normalized);
    notImported.push(trimmed);
  }

  // A line that is listed whole already has them inside.
  const others = unplaced.filter((text) => !notImported.some((line) => line.includes(text)));
  return { notImported: [...notImported, ...others], missingContact };
}
