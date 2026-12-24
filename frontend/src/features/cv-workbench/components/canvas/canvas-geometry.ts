/**
 * @file canvas-geometry.ts
 * @description Where things go over the drawn pages. Boxes in points are relative to their page;
 * rects in pixels are relative to the page stack (`#cv-print-sheet`).
 */

export interface PxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface PtBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Size {
  width: number;
  height: number;
}

/** The gap of `.pagesStack` in pdf-live-canvas.module.css. */
const PAGE_GAP = 24;

export function pageRectsOf(pages: ReadonlyArray<Size>) {
  const stackWidth = pages.reduce((max, page) => Math.max(max, page.width), 0);
  const pageRects: PxRect[] = [];
  let top = 0;
  for (const { width, height } of pages) {
    pageRects.push({ left: (stackWidth - width) / 2, top, width, height });
    top += height + PAGE_GAP;
  }
  return { pageRects, stackWidth, stackHeight: Math.max(0, top - PAGE_GAP) };
}

export function anchorRectOf(box: PtBox, pageRect: PxRect, pageSizePt: Size): PxRect {
  const scaleX = pageRect.width / pageSizePt.width;
  const scaleY = pageRect.height / pageSizePt.height;
  return {
    left: pageRect.left + box.x * scaleX,
    top: pageRect.top + box.y * scaleY,
    width: box.width * scaleX,
    height: box.height * scaleY,
  };
}

const CARD_WIDTH = 380;
/** About the height of a small card: with less room than this below, it opens above. */
const CARD_ROOM = 260;
const MARGIN = 8;

/** Under the field; above it at the end of the last page. Always inside the page's width. */
export function popoverPlacement(anchor: PxRect, stack: Size) {
  const width = Math.min(CARD_WIDTH, Math.max(240, stack.width - 2 * MARGIN));
  const left = Math.max(MARGIN, Math.min(anchor.left, stack.width - width - MARGIN));
  const bottomEdge = anchor.top + anchor.height;
  const goesBelow = bottomEdge + CARD_ROOM <= stack.height || anchor.top < CARD_ROOM;
  return {
    left,
    width,
    top: goesBelow ? bottomEdge + MARGIN : undefined,
    bottom: goesBelow ? undefined : stack.height - anchor.top + MARGIN,
  };
}

/** The action bar's height and its distance from the block. */
const BAR_ROOM = 44;

export function barPlacement(block: PtBox, pageSizePt: Size, pageHeightPx: number) {
  return {
    below: (block.y / pageSizePt.height) * pageHeightPx < BAR_ROOM,
    // The bar is wider than a side column, so there it grows towards the middle of the page.
    atStart: block.x + block.width < pageSizePt.width / 2,
  };
}
