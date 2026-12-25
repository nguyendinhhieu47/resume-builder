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

/** The action bar's height and its distance from the block: see pdf-block-action-bar.module.css. */
const BAR_ROOM = 44;
/** The same where the buttons are large enough for a finger. */
const COARSE_BAR_ROOM = 64;

export function barPlacement(block: PtBox, pageSizePt: Size, pageHeightPx: number, isCoarse: boolean) {
  const right = block.x + block.width;
  // The bar is wider than a side column, so there it grows towards the middle of the page.
  const atStart = right < pageSizePt.width / 2;
  return {
    below: (block.y / pageSizePt.height) * pageHeightPx < (isCoarse ? COARSE_BAR_ROOM : BAR_ROOM),
    atStart,
    /** From the page's edge to the bar, as a share of the page's width. */
    inset: (atStart ? block.x : pageSizePt.width - right) / pageSizePt.width,
  };
}

/** The widest bar that has words, which is also its `max-width`. */
const FULL_BAR_WIDTH = 640;
/** The canvas's own padding: `.bar` sticks inside of it. */
const CANVAS_GUTTER = 16;

export function barMaxWidth(viewportWidth: number) {
  return Math.min(FULL_BAR_WIDTH, viewportWidth - 2 * CANVAS_GUTTER);
}

/** Whether the bar's buttons are icons only. */
export function isBarCompact(pageWidth: number, viewportWidth: number) {
  return Math.min(pageWidth, barMaxWidth(viewportWidth)) < FULL_BAR_WIDTH;
}
