/**
 * @file ai-content.ts
 * @description The CV as the AI gets it. Ticking "I currently work here" keeps the end date in the
 * CV, for when the box is unticked again. The CV does not show that date, and the AI would take it
 * for a contradiction.
 */

import type { CvContent } from '@/contracts/cv.contract';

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

export function contentForAi(content: CvContent): CvContent {
  return {
    ...content,
    experience: content.experience.map(entryForAi),
    ...(content.volunteer ? { volunteer: content.volunteer.map(entryForAi) } : {}),
  };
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
