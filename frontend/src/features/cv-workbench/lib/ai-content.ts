/**
 * @file ai-content.ts
 * @description The CV as the AI gets it. Ticking "I currently work here" keeps the end date in the
 * CV, for when the box is unticked again. The CV does not show that date, and the AI would take it
 * for a contradiction. Nor does it get what was added and is still empty: it would fill it in.
 */

import type { CvContent } from '@/contracts/cv.contract';

import { hasContent, saidOf } from '../../../lib/cv-entries.ts';

interface Period {
  id?: string;
  endDate?: string | null;
  isCurrentRole?: boolean;
}

const hidesEndDate = ({ endDate, isCurrentRole }: Period) => Boolean(isCurrentRole && endDate);

/** One entry of any section. */
export function entryForAi<T extends object>(entry: T): T {
  return hidesEndDate(entry) ? { ...entry, endDate: null } : entry;
}

/** The entries of a section that have something in them, without empty bullet points. */
export function entriesForAi<T extends object>(entries: readonly T[]): T[] {
  return entries.filter((entry) => entry && hasContent(entry)).map((entry) => {
    const { highlights } = entry as { highlights?: string[] };
    const isFull = !highlights || highlights.every((text) => text?.trim());
    return entryForAi(isFull ? entry : { ...entry, highlights: saidOf(highlights) });
  });
}

export function contentForAi(content: CvContent): CvContent {
  const sections = Object.entries(content).map(([section, value]) => [
    section,
    Array.isArray(value) ? entriesForAi(value as object[]) : value,
  ]);
  return Object.fromEntries(sections) as CvContent;
}

/** A section that the AI sends back, with the end dates it was not told about. */
export function withHiddenEndDates(before: unknown, after: unknown): unknown {
  if (!Array.isArray(before) || !Array.isArray(after)) return after;
  const hidden = new Map((before as Period[]).filter(hidesEndDate).map(({ id, endDate }) => [id, endDate]));
  if (hidden.size === 0) return after;
  return (after as Array<Period | null>).map((entry) =>
    entry?.id && !entry.endDate && hidden.has(entry.id) ? { ...entry, endDate: hidden.get(entry.id) } : entry,
  );
}
