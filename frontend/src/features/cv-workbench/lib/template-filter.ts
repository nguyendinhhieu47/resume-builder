import type { CvTemplate, TemplateCategory, TemplateIndustry } from './templates.ts';

export type TemplateStyleFilter = 'all' | TemplateCategory;

/** Style options in display order: ATS-friendly first, the photo & colour group last. */
export const TEMPLATE_STYLE_FILTERS: readonly TemplateStyleFilter[] = [
  'all',
  'ats-standard',
  'modern',
  'creative',
  'engineering',
  'executive',
  'photo',
];

export interface TemplateFilterState {
  columns: 'all' | 1 | 2;
  industry: TemplateIndustry;
  style: TemplateStyleFilter;
  query: string;
}

/**
 * Templates matching every active filter, in catalog order. `searchText` returns the
 * strings a query may match (localised name, best-for line, ...) besides id-level tags.
 */
export function filterTemplates(
  templates: readonly CvTemplate[],
  filter: TemplateFilterState,
  searchText: (tpl: CvTemplate) => readonly string[]
): CvTemplate[] {
  const q = filter.query.trim().toLowerCase();
  return templates.filter((tpl) => {
    if (filter.columns !== 'all' && tpl.columns !== filter.columns) return false;
    if (filter.industry !== 'all' && tpl.industry !== filter.industry) return false;
    if (filter.style !== 'all' && tpl.category !== filter.style) return false;
    if (!q) return true;
    const haystack = [...searchText(tpl), tpl.name, tpl.badge, tpl.industryLabel, tpl.subtitle, ...tpl.tags];
    return haystack.some((text) => text.toLowerCase().includes(q));
  });
}
