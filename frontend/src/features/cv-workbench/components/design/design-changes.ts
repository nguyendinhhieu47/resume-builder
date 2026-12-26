/**
 * What the design panel changes in a CV's design.
 *
 * A change also writes out every value the sheet shows and the design does not store (`pinDesign`).
 */

import type { DesignConfig, ResumeSectionOrderKey } from '../../../../contracts/cv.contract.ts';
import { pinDesign, templateValues } from '../../../../lib/pdf-engine/design-values.ts';
import type { TemplateStyleSpec } from '../../../../lib/pdf-engine/template-specs.ts';
import { isBuiltInDefaultSectionTitle } from '../../../../lib/resume-presets.ts';

/** `undefined` removes the key. */
export type DesignPatch = { [K in keyof DesignConfig]?: DesignConfig[K] | undefined };

/** What the CV says, not how it looks: resetting the design leaves these alone. */
const KEPT_KEYS = ['documentLanguage', 'industry', 'sectionOrder', 'sectionTitles'] as const;

const isKept = (key: string) => (KEPT_KEYS as readonly string[]).includes(key);

/** The stored type calls some keys required, but a new CV is stored as `{}`. */
const asDesign = (entries: [string, unknown][]) =>
  Object.fromEntries(entries.filter(([, value]) => value !== undefined)) as DesignConfig;

/** The design with the patch applied, or the very same object when that changes nothing. */
export function patchDesign(
  design: DesignConfig | undefined,
  patch: DesignPatch,
  spec: TemplateStyleSpec,
): DesignConfig | undefined {
  const shown: Record<string, unknown> = pinDesign(design, spec);
  if (Object.entries(patch).every(([key, value]) => shown[key] === value)) return design;
  return pinDesign(asDesign(Object.entries({ ...design, ...patch })), spec);
}

/** Section headings the person typed; the default ones of a language would stay in that language. */
export function ownSectionTitles(titles: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(titles).filter(
      ([key, title]) => title && !isBuiltInDefaultSectionTitle(key as ResumeSectionOrderKey, title),
    ),
  );
}

export function resetDesign(design: DesignConfig | undefined, spec: TemplateStyleSpec): DesignConfig {
  return pinDesign(asDesign(Object.entries(design ?? {}).filter(([key]) => isKept(key))), spec);
}

/** Nothing to reset: every value a reset sets is absent or the template's own. */
export function isDesignDefault(design: DesignConfig | undefined, spec: TemplateStyleSpec): boolean {
  const defaults: Record<string, unknown> = templateValues(spec);
  return Object.entries(design ?? {}).every(
    // The stored line height is not drawn, so it cannot make a design differ.
    ([key, value]) => isKept(key) || key === 'lineHeight' || value === undefined || value === defaults[key],
  );
}

const sorted = (value: unknown) =>
  JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );

/**
 * Undoes a reset: what the reset sets comes from `before`, the rest stays as it is now. Gives
 * `current` itself when that is already what is on screen.
 */
export function restoreDesign(
  current: DesignConfig | undefined,
  before: DesignConfig,
  spec: TemplateStyleSpec,
): DesignConfig | undefined {
  const restored = asDesign([
    ...Object.entries(current ?? {}).filter(([key]) => isKept(key)),
    ...Object.entries(before).filter(([key]) => !isKept(key)),
  ]);
  return sorted(pinDesign(restored, spec)) === sorted(pinDesign(current, spec)) ? current : restored;
}

let steps = 0;

/** A history key no other change has, so that change is an undo step of its own. */
export const ownStepKey = () => `design:${++steps}`;
