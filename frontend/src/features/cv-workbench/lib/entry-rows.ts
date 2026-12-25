import type { CvContent } from '@/contracts/cv.contract';

import { getEntrySummaries, type ListSectionId } from './editor-selection.ts';

interface PeriodWords {
  locale: string;
  /** Stands for the end of something still going on. */
  present: string;
}

interface RowWords extends PeriodWords {
  /** The name of a language level such as `fluent`. */
  levelOf: (fluency: string) => string;
}

interface Dates {
  startDate: string;
  endDate: string | null;
  isCurrentRole?: boolean;
}

/** `2022-04` and `2022-04-01` as month and year; a year, or what somebody typed, as it is. */
function formatDate(value: string | null, locale: string): string {
  const text = value?.trim() ?? '';
  const match = /^(\d{4})-(0[1-9]|1[0-2])(-\d{2})?$/.exec(text);
  if (!match) return text;
  const [, year, month] = match;
  return /^(zh|ja|ko)/.test(locale) ? `${year}/${month}` : `${month}/${year}`;
}

export function formatPeriod({ startDate, endDate, isCurrentRole }: Dates, { locale, present }: PeriodWords): string {
  const start = formatDate(startDate, locale);
  if (isCurrentRole) return start && `${start} – ${present}`;
  return [start, formatDate(endDate, locale)].filter(Boolean).join(' – ');
}

const join = (...parts: string[]) => parts.map((part) => part.trim()).filter(Boolean).join(' · ');

export interface EntryRow {
  id: string;
  /** Empty when the entry has no name yet. */
  title: string;
  /** Where and when, or what is in it. */
  detail: string;
  isHidden: boolean;
}

/** The entries of a section as the editor lists them. */
export function getEntryRows(content: CvContent, sectionId: ListSectionId, words: RowWords): EntryRow[] {
  const detailAt = (index: number, fallback: string): string => {
    switch (sectionId) {
      case 'experience': {
        const entry = content.experience[index];
        return join(entry.company, formatPeriod(entry, words));
      }
      case 'volunteer': {
        const entry = content.volunteer[index];
        return join(entry.organization, formatPeriod(entry, words));
      }
      case 'education': {
        const entry = content.education[index];
        return join(entry.degree, entry.field, formatPeriod(entry, words));
      }
      case 'awards':
      case 'certifications':
        return join(fallback, formatDate(content[sectionId][index].date, words.locale));
      case 'languages':
        return words.levelOf(fallback);
      default:
        return fallback;
    }
  };

  return getEntrySummaries(content, sectionId).map(({ id, title, subtitle, hidden }, index) => ({
    id,
    title: title.trim(),
    detail: detailAt(index, subtitle),
    isHidden: hidden,
  }));
}

/**
 * The row to go to once the one at `index` is gone: the next, else the one before. By position,
 * because skill groups without an id are named by theirs, so the next one takes over the id.
 */
export function rowAfterRemoval(rows: readonly EntryRow[], index: number): EntryRow | undefined {
  return rows[index] ?? rows.at(-1);
}
