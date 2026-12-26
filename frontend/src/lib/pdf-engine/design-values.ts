/**
 * @file design-values.ts
 * @description The one rule for a design value that is not stored: it is the template's own. A CV
 * written by an agent has a design of `{}`, and a change to one setting must not move the others.
 */

import type { DesignConfig } from '../../contracts/cv.contract.ts';
import { getTemplateSpec, type TemplateStyleSpec } from './template-specs.ts';

/** What the engine draws when these are absent. */
export const templateValues = (spec: TemplateStyleSpec) => ({
  paperSize: 'a4' as const,
  fontSize: spec.defaultBaseFontSize,
  marginMm: spec.defaultMarginMm,
  // The engine takes the line height from the template whatever is stored.
  lineHeight: spec.defaultLineHeight,
});

/** The design with every value written out that the sheet shows. */
export function pinDesign(design: Partial<DesignConfig> | undefined, spec: TemplateStyleSpec): DesignConfig {
  const given = Object.entries(design ?? {}).filter(([, value]) => value !== undefined);
  return { ...templateValues(spec), ...Object.fromEntries(given) };
}

/** The CV's design with `changes`; everything else looks as it did. */
export const changedDesign = (
  cv: { templateId: string; designConfig?: DesignConfig },
  changes: Partial<DesignConfig>,
): DesignConfig => pinDesign({ ...cv.designConfig, ...changes }, getTemplateSpec(cv.templateId));
