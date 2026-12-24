import { TEMPLATE_STYLE_FILTERS, type TemplateStyleFilter } from './template-filter.ts';
import type { CvTemplate } from './templates.ts';

/** How many templates each style filter shows, in the order of the filters. */
export function countByStyle(
  templates: readonly Pick<CvTemplate, 'category'>[],
): Record<TemplateStyleFilter, number> {
  const count = (style: TemplateStyleFilter) =>
    style === 'all' ? templates.length : templates.filter((tpl) => tpl.category === style).length;
  // Every filter gets an entry, so the object is complete.
  return Object.fromEntries(TEMPLATE_STYLE_FILTERS.map((style) => [style, count(style)])) as Record<
    TemplateStyleFilter,
    number
  >;
}
