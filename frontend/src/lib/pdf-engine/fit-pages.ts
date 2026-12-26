/**
 * @file fit-pages.ts
 * @description What depends on how many pages a CV takes, which is known only once it is drawn: a CV
 * of one page has no page number, and one with only a few lines on its last page is drawn with less
 * space between its parts, if that saves the page.
 */

import type { ElementInfo, LayoutInfo } from '@formepdf/core';

export const PAGE_NUMBER_STYLE = { fontSize: 8.5, lineHeight: 1.2 };

/**
 * Where the number stands: in the margin, so that it takes no line from the text. A page without one
 * keeps the room: otherwise the text would move, and drawing it again could give another number of
 * pages. The frame of a card reaches below the last line, which the engine does not count.
 */
export function pageFoot(marginPt: number, hasCards: boolean): { marginBottom: number; paddingTop: number } {
  const paddingTop = hasCards ? 16 : 6;
  const height = paddingTop + PAGE_NUMBER_STYLE.fontSize * PAGE_NUMBER_STYLE.lineHeight;
  return { marginBottom: Math.max(8, marginPt + 14 - height), paddingTop };
}

export interface Look {
  showsPageNumbers: boolean;
  isTight: boolean;
}

export interface PageUse {
  pages: number;
  /** How far down its last page the text goes, from 0 to 1. */
  lastPageUsed: number;
}

/** Less than this on the last page may fit on the one before. */
const FEW_LINES = 0.27;

/** While someone writes, the next drawing nearly always has as many pages as the last. */
let hadSeveralPages = false;

export async function fitPages<T>(draw: (look: Look) => Promise<T>, measure: (drawn: T) => PageUse): Promise<T> {
  const guess = hadSeveralPages;
  const drawn = await draw({ showsPageNumbers: guess, isTight: false });
  const { pages, lastPageUsed } = measure(drawn);

  if (pages > 1 && lastPageUsed < FEW_LINES) {
    const tight = await draw({ showsPageNumbers: pages > 2, isTight: true });
    if (measure(tight).pages < pages) {
      hadSeveralPages = pages > 2;
      return tight;
    }
  }
  hadSeveralPages = pages > 1;
  return hadSeveralPages === guess ? drawn : draw({ showsPageNumbers: hadSeveralPages, isTight: false });
}

/** Taller than the page number and the space below it, on any paper with any margin. */
const FOOT_PT = 100;

export function pageUse({ pages }: LayoutInfo): PageUse {
  const last = pages[pages.length - 1];
  if (!last) return { pages: 0, lastPageUsed: 0 };
  let bottom = 0;
  const visit = (element: ElementInfo) => {
    if (element.nodeType.startsWith('Text') && element.y < last.height - FOOT_PT) {
      bottom = Math.max(bottom, element.y + element.height);
    }
    element.children?.forEach(visit);
  };
  last.elements.forEach(visit);
  return { pages: pages.length, lastPageUsed: bottom / last.height };
}
