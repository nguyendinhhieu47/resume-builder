/** The arithmetic of the editor's split pane. A ratio is the panel's share of the stage, in percent. */

const MIN_RATIO = 25;
const MAX_RATIO = 75;
export const DEFAULT_SPLIT_RATIO = 50;
const KEY_STEP = 2;

// The same widths as in split-pane.module.css.
const PANEL_MIN_WIDTH = 320;
const PREVIEW_MIN_WIDTH = 360;
const SPLITTER_WIDTH = 12;

export interface SplitBounds {
  min: number;
  max: number;
}

const within = (value: number, { min, max }: SplitBounds) => Math.min(Math.max(value, min), max);

/** 25–75, and `fallback` for anything that is not a number. */
export function clampSplitRatio(value: unknown, fallback = DEFAULT_SPLIT_RATIO): number {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isFinite(number)) return fallback;
  return within(number, { min: MIN_RATIO, max: MAX_RATIO });
}

/** The ratios a stage of this width can show, given the panes' minimum widths. */
export function splitBounds(width: number): SplitBounds {
  if (width <= 0) return { min: MIN_RATIO, max: MAX_RATIO };
  const min = clampSplitRatio((PANEL_MIN_WIDTH / width) * 100);
  const max = clampSplitRatio(((width - PREVIEW_MIN_WIDTH - SPLITTER_WIDTH) / width) * 100);
  return { min, max: Math.max(min, max) };
}

/** The ratio that puts the middle of the splitter at `clientX`. */
export function ratioAtPointer(clientX: number, left: number, width: number, bounds: SplitBounds): number {
  return within(((clientX - left - SPLITTER_WIDTH / 2) / width) * 100, bounds);
}

/** Where a key moves the splitter from `current`; `null` for a key that does not. */
export function ratioForKey(key: string, current: number, bounds: SplitBounds): number | null {
  if (key === 'Home') return bounds.min;
  if (key === 'End') return bounds.max;
  if (key === 'ArrowLeft') return within(current - KEY_STEP, bounds);
  if (key === 'ArrowRight') return within(current + KEY_STEP, bounds);
  return null;
}
