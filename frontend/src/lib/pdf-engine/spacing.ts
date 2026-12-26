/**
 * @file spacing.ts
 * @description The distances on a CV page, in points, from one scale: a section is clearly further
 * from the one above it than an entry is, and a heading is close to what it is the heading of.
 */

import type { TemplateStyleSpec } from './template-specs';

export interface PageSpacing {
  /** Above the heading of a section. */
  section: number;
  /** Between a heading and its text. */
  heading: number;
  /** Between jobs, schools, projects and the like. */
  entry: number;
  /** Between entries of a line or two: certificates and awards. */
  shortEntry: number;
}

const NORMAL: PageSpacing = { section: 12, heading: 4, entry: 6.5, shortEntry: 4.5 };
const COMPACT: PageSpacing = { section: 10, heading: 3, entry: 4.5, shortEntry: 3.5 };

/** See `fitPages`. */
const TIGHT: PageSpacing = { section: 9, heading: 3.5, entry: 5.5, shortEntry: 4 };
const TIGHT_COMPACT: PageSpacing = { section: 7, heading: 2.5, entry: 4, shortEntry: 3 };

export function spacingOf(spec: Pick<TemplateStyleSpec, 'id' | 'defaultMarginMm'>, isTight: boolean): PageSpacing {
  const isCompact = spec.defaultMarginMm <= 13 || spec.id === 'compact-dense';
  if (isTight) return isCompact ? TIGHT_COMPACT : TIGHT;
  return isCompact ? COMPACT : NORMAL;
}
