import type { CvTemplate } from './templates.ts';

export interface TemplateDisplayText {
  name: string;
  subtitle: string;
  description: string;
  bestFor: string;
  /** Only photo templates have their own list. */
  features?: string[];
}

/**
 * Display text of a template. Photo templates are localised through
 * `common.photoTemplates.<id>`; the others keep their catalog text.
 * `translate` resolves keys inside the `common` namespace.
 */
export function resolveTemplateDisplay(tpl: CvTemplate, translate: (key: string) => string): TemplateDisplayText {
  if (tpl.category !== 'photo') {
    return { name: tpl.name, subtitle: tpl.subtitle, description: tpl.description, bestFor: tpl.bestFor };
  }
  const base = `photoTemplates.${tpl.id}`;
  return {
    name: translate(`${base}.name`),
    subtitle: translate(`${base}.subtitle`),
    description: translate(`${base}.description`),
    bestFor: translate(`${base}.bestFor`),
    features: (tpl.featureKeys ?? []).map((k) => translate(`photoTemplates.features.${k}`)),
  };
}
