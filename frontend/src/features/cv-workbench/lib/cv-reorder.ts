/**
 * @file cv-reorder.ts
 * @description Pure immutable reorder helpers for CV sections, section entries, highlights,
 * and vertical drop-slot geometry shared by the Editor Panel and Live PDF Preview Canvas.
 */

import type {
  CvDetail,
  DesignConfig,
  ResumeSectionOrderKey,
} from '../../../contracts/cv.contract.ts';
import { resolveEffectiveSectionOrder } from '../../../lib/resume-presets.ts';
import { skillEntryId, type ListSectionId } from './editor-selection.ts';
import type { HighlightSectionId } from './inline-field-binding.ts';

const DEFAULT_DESIGN_BASE: DesignConfig = {
  paperSize: 'a4',
  fontSize: 10.5,
  lineHeight: 0.62,
  marginMm: 16,
};

/**
 * Moves an element within an array immutably. Returns the original array reference
 * when `fromIndex === toIndex` or when either index is out of bounds.
 */
export function moveArrayItem<T>(
  items: readonly T[],
  fromIndex: number,
  toIndex: number
): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    return items as T[];
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Reorders `fromItem` to `toVisibleIndex` within `visibleSubset`, writing the reordered
 * subset back into the exact slot positions occupied by `visibleSubset` in `fullOrder`
 * so non-visible items stay pinned at their original positions.
 */
export function reorderSubsetInOrder<T>(
  fullOrder: readonly T[],
  visibleSubset: readonly T[],
  fromItem: T,
  toVisibleIndex: number
): T[] {
  const fromVisibleIdx = visibleSubset.indexOf(fromItem);
  if (fromVisibleIdx < 0 || toVisibleIndex < 0 || toVisibleIndex >= visibleSubset.length) {
    return fullOrder as T[];
  }
  if (fromVisibleIdx === toVisibleIndex) {
    return fullOrder as T[];
  }

  const reorderedSubset = moveArrayItem(visibleSubset, fromVisibleIdx, toVisibleIndex);
  const subsetSet = new Set(visibleSubset);
  let cursor = 0;
  return fullOrder.map((item) => (subsetSet.has(item) ? reorderedSubset[cursor++] : item));
}

function areArraysEqual<T>(a: readonly T[], b: readonly T[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function moveSectionOrderInCv(
  prev: CvDetail,
  key: ResumeSectionOrderKey,
  direction: 'up' | 'down',
  visibleKeys?: readonly ResumeSectionOrderKey[]
): CvDetail {
  const fullOrder = resolveEffectiveSectionOrder(prev.designConfig);
  const subset = visibleKeys ? visibleKeys.filter((k) => fullOrder.includes(k)) : fullOrder;
  const idx = subset.indexOf(key);
  if (idx < 0) return prev;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= subset.length) return prev;
  return reorderSectionOrderInCv(prev, key, targetIdx, subset);
}

export function reorderSectionOrderInCv(
  prev: CvDetail,
  key: ResumeSectionOrderKey,
  toVisibleIndex: number,
  visibleKeys?: readonly ResumeSectionOrderKey[]
): CvDetail {
  const fullOrder = resolveEffectiveSectionOrder(prev.designConfig);
  const subset = visibleKeys ? visibleKeys.filter((k) => fullOrder.includes(k)) : fullOrder;
  const nextOrder = reorderSubsetInOrder(fullOrder, subset, key, toVisibleIndex);
  if (nextOrder === fullOrder || areArraysEqual(fullOrder, nextOrder)) {
    return prev;
  }
  return {
    ...prev,
    designConfig: {
      ...DEFAULT_DESIGN_BASE,
      ...(prev.designConfig ?? {}),
      sectionOrder: nextOrder,
    },
  };
}

type ListEntry = { id?: string; hidden?: boolean };

function getSectionList(cv: CvDetail, sectionId: ListSectionId): ListEntry[] {
  return ((cv.content[sectionId] as ListEntry[] | undefined) ?? []);
}

export function findListItemIndex(
  cv: CvDetail,
  sectionId: ListSectionId,
  itemId: string
): number {
  const list = getSectionList(cv, sectionId);
  if (sectionId === 'skills') {
    return list.findIndex((item, idx) => skillEntryId(item, idx) === itemId);
  }
  return list.findIndex((item) => item.id === itemId);
}

function withSectionList(
  prev: CvDetail,
  sectionId: ListSectionId,
  nextList: ListEntry[]
): CvDetail {
  return {
    ...prev,
    content: {
      ...prev.content,
      [sectionId]: nextList,
    },
  };
}

export function moveSectionItemInCv(
  prev: CvDetail,
  sectionId: ListSectionId,
  itemId: string,
  direction: 'up' | 'down',
  opts?: { visibleOnly?: boolean }
): CvDetail {
  const list = getSectionList(prev, sectionId);
  const fromIndex = findListItemIndex(prev, sectionId, itemId);
  if (fromIndex < 0) return prev;

  if (!opts?.visibleOnly) {
    const toIndex = direction === 'up' ? fromIndex - 1 : fromIndex + 1;
    if (toIndex < 0 || toIndex >= list.length) return prev;
    const nextList = moveArrayItem(list, fromIndex, toIndex);
    return nextList === list ? prev : withSectionList(prev, sectionId, nextList);
  }

  const step = direction === 'up' ? -1 : 1;
  let siblingIndex = fromIndex + step;
  while (siblingIndex >= 0 && siblingIndex < list.length) {
    if (!list[siblingIndex]?.hidden) {
      break;
    }
    siblingIndex += step;
  }
  if (siblingIndex < 0 || siblingIndex >= list.length) return prev;

  const nextList = moveArrayItem(list, fromIndex, siblingIndex);
  return nextList === list ? prev : withSectionList(prev, sectionId, nextList);
}

export function reorderSectionItemInCv(
  prev: CvDetail,
  sectionId: ListSectionId,
  fromItemId: string,
  toIndex: number
): CvDetail {
  const list = getSectionList(prev, sectionId);
  const fromIndex = findListItemIndex(prev, sectionId, fromItemId);
  if (fromIndex < 0 || toIndex < 0 || toIndex >= list.length || fromIndex === toIndex) {
    return prev;
  }
  const nextList = moveArrayItem(list, fromIndex, toIndex);
  return nextList === list ? prev : withSectionList(prev, sectionId, nextList);
}

export function reorderSectionItemRelativeToId(
  prev: CvDetail,
  sectionId: ListSectionId,
  fromItemId: string,
  targetItemId: string,
  placement: 'before' | 'after'
): CvDetail {
  if (fromItemId === targetItemId) return prev;
  const list = getSectionList(prev, sectionId);
  const fromIndex = findListItemIndex(prev, sectionId, fromItemId);
  const targetRawIndex = findListItemIndex(prev, sectionId, targetItemId);
  if (fromIndex < 0 || targetRawIndex < 0) return prev;

  const withoutMoved = list.filter((_, idx) => idx !== fromIndex);
  const targetIdxInRemaining =
    targetRawIndex > fromIndex ? targetRawIndex - 1 : targetRawIndex;
  const insertAt = placement === 'after' ? targetIdxInRemaining + 1 : targetIdxInRemaining;
  if (insertAt === fromIndex) return prev;

  const nextList = [...withoutMoved];
  nextList.splice(insertAt, 0, list[fromIndex]);
  return withSectionList(prev, sectionId, nextList);
}

export function reorderEntryHighlightsInCv(
  prev: CvDetail,
  sectionId: HighlightSectionId,
  itemId: string,
  fromIndex: number,
  toIndex: number
): CvDetail {
  const list = (prev.content[sectionId] ?? []) as Array<{
    id?: string;
    highlights?: string[];
  }>;
  const targetEntry = list.find((item) => item.id === itemId);
  if (!targetEntry) return prev;
  const highlights = targetEntry.highlights ?? [];
  const nextHighlights = moveArrayItem(highlights, fromIndex, toIndex);
  if (nextHighlights === highlights) return prev;

  return {
    ...prev,
    content: {
      ...prev.content,
      [sectionId]: list.map((item) =>
        item.id === itemId ? { ...item, highlights: nextHighlights } : item
      ),
    },
  };
}

export interface VerticalRect {
  top: number;
  bottom: number;
}

/**
 * Computes the insertion slot `0..rects.length` and indicator Y position from a pointer Y
 * coordinate and an ordered list of vertical sibling boxes.
 */
export function computeVerticalDropSlot(
  pointerY: number,
  rects: readonly VerticalRect[]
): { insertIndex: number; indicatorY: number } {
  if (rects.length === 0) {
    return { insertIndex: 0, indicatorY: pointerY };
  }

  for (let i = 0; i < rects.length; i += 1) {
    const rect = rects[i];
    const mid = (rect.top + rect.bottom) / 2;
    if (pointerY < mid) {
      if (i === 0) {
        return { insertIndex: 0, indicatorY: rect.top };
      }
      const prevRect = rects[i - 1];
      return {
        insertIndex: i,
        indicatorY: (prevRect.bottom + rect.top) / 2,
      };
    }
  }

  return {
    insertIndex: rects.length,
    indicatorY: rects[rects.length - 1].bottom,
  };
}
