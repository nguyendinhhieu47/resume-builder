import type { CvDetail } from '@/contracts/cv.contract';

import { findListItemIndex } from './cv-reorder.ts';
import type { ListSectionId } from './editor-selection.ts';

type Entry = { id?: string };

/** A deleted entry, with the list it was in. */
export interface RemovedEntry {
  sectionId: ListSectionId;
  index: number;
  list: readonly Entry[];
}

/** What to remember of an entry before it is deleted; `null` when there is no such entry. */
export function takeEntry(cv: CvDetail, sectionId: ListSectionId, itemId: string): RemovedEntry | null {
  const index = findListItemIndex(cv, sectionId, itemId);
  return index < 0 ? null : { sectionId, index, list: cv.content[sectionId] ?? [] };
}

/** Skill groups may have no id; those are the same when they say the same. */
function isSameEntry(a: Entry, b: Entry): boolean {
  return a.id || b.id ? a.id === b.id : JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Adds a deleted entry again and leaves every other edit alone. It goes before the first of its
 * old followers that is still there, else after the last of the entries that came before it.
 */
export function putEntryBack(cv: CvDetail, { sectionId, index, list }: RemovedEntry): CvDetail {
  const entry = list[index];
  const now: readonly Entry[] = cv.content[sectionId] ?? [];
  const indexNow = (item: Entry) => now.findIndex((other) => isSameEntry(item, other));
  if (indexNow(entry) >= 0) return cv;

  const follower = list.slice(index + 1).map(indexNow).find((at) => at >= 0);
  const leader = list.slice(0, index).reverse().map(indexNow).find((at) => at >= 0);
  const at = follower ?? (leader === undefined ? now.length : leader + 1);
  return {
    ...cv,
    content: { ...cv.content, [sectionId]: [...now.slice(0, at), entry, ...now.slice(at)] },
  };
}
