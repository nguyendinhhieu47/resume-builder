/**
 * @file fit-zoom.ts
 * @description Zoom maths for fitting the A4 preview page inside a narrow viewport.
 */

/** CSS width of an A4 page at 100% zoom (96 dpi). */
export const PAGE_CSS_WIDTH = 794;
/** Zoom-out floor on wide screens; narrow screens may go lower to fit the page. */
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 1.6;
/** Horizontal padding of the preview viewport (16px on each side). */
const VIEWPORT_GUTTER = 32;
const FIT_FLOOR = 0.25;

/** Largest zoom (at most 100%) at which a full page width fits `availableWidth`. */
export function computeFitZoom(availableWidth: number): number {
  if (!Number.isFinite(availableWidth) || availableWidth <= 0) return 1;
  const fit = Math.floor(((availableWidth - VIEWPORT_GUTTER) / PAGE_CSS_WIDTH) * 100) / 100;
  return Math.max(FIT_FLOOR, Math.min(1, fit));
}

/** Zoom-out floor: the usual minimum, or the fit zoom when the screen is narrower. */
export function minZoomFor(fitZoom: number): number {
  return Math.min(MIN_ZOOM, fitZoom);
}
