import { isPhotoTemplate } from '../../../lib/pdf-engine/template-specs-photo.ts';
import { RETIRED_TEMPLATE_NAMES } from './templates-retired.ts';
import { RESUME_TEMPLATES, type CvTemplate } from './templates.ts';

export interface TemplateDisplayText {
  name: string;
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
    return { name: tpl.name, bestFor: tpl.bestFor };
  }
  const base = `photoTemplates.${tpl.id}`;
  return {
    name: translate(`${base}.name`),
    bestFor: translate(`${base}.bestFor`),
    features: (tpl.featureKeys ?? []).map((k) => translate(`photoTemplates.features.${k}`)),
  };
}

/** What the template of a CV is called, also when it is no longer offered. */
export function templateNameOf(id: string, translate: (key: string) => string): string {
  const tpl = RESUME_TEMPLATES.find((candidate) => candidate.id === id);
  if (tpl) return resolveTemplateDisplay(tpl, translate).name;
  if (isPhotoTemplate(id)) return translate(`photoTemplates.${id}.name`);
  return RETIRED_TEMPLATE_NAMES[id] ?? id;
}
