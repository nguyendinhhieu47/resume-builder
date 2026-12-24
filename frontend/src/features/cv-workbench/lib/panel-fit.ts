/** Space kept between the panel or the card and the edge of the window, in CSS px. */
export const PANEL_GAP = 24;

export interface PageScrollInput {
  panelTop: number;
  /** Where the panel stops when the page scrolls. */
  stickyTop: number;
  /** The height at which the choices and the Create button are in view together. */
  needed: number;
  cardTop: number;
  cardBottom: number;
  windowHeight: number;
}

/**
 * How far to scroll the page when a panel opens, all tops and bottoms measured from the window's:
 * up to its sticky line if it is too low for its choices, and as far as the pressed card needs.
 */
export function pageScroll(input: PageScrollInput): number {
  const { panelTop, stickyTop, needed, cardTop, cardBottom, windowHeight } = input;
  const isLow = windowHeight - panelTop - PANEL_GAP < needed;
  const forPanel = isLow ? Math.max(panelTop - stickyTop, 0) : 0;
  const top = cardTop - forPanel;
  const below = cardBottom - forPanel + PANEL_GAP - windowHeight;
  if (top < stickyTop) return forPanel + top - stickyTop;
  return below > 0 ? forPanel + Math.min(below, top - stickyTop) : forPanel;
}
