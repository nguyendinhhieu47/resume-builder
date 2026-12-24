/**
 * What the design panel changes in a CV's design.
 *
 * The PDF engine takes an absent size, margin or paper from the template, but the contract fills
 * absent ones with its own numbers when the server's copy is read. So a change writes what the
 * sheet shows for every such value, and the saved design looks the same when it is read again.
 */

import type { DesignConfig, ResumeSectionOrderKey } from '../../../../contracts/cv.contract.ts';
import type { TemplateStyleSpec } from '../../../../lib/pdf-engine/template-specs.ts';
import { isBuiltInDefaultSectionTitle } from '../../../../lib/resume-presets.ts';

/** `undefined` removes the key. */
export type DesignPatch = { [K in keyof DesignConfig]?: DesignConfig[K] | undefined };

/** Set in the editor, not in this panel: resetting the design leaves them alone. */
const KEPT_KEYS = ['industry', 'sectionOrder', 'sectionTitles'] as const;

const isKept = (key: string) => (KEPT_KEYS as readonly string[]).includes(key);

/** The stored type calls some keys required, but a new CV is stored as `{}`. */
const asDesign = (entries: [string, unknown][]) =>
  Object.fromEntries(entries.filter(([, value]) => value !== undefined)) as DesignConfig;

/** What the engine draws when these are absent. */
const templateValues = (spec: TemplateStyleSpec) => ({
  paperSize: 'a4' as const,
  fontSize: spec.defaultBaseFontSize,
  marginMm: spec.defaultMarginMm,
  // The engine takes the line height from the template whatever is stored.
  lineHeight: spec.defaultLineHeight,
});

/** The design with every value the contract would otherwise fill in. */
export function pinDesign(design: DesignConfig | undefined, spec: TemplateStyleSpec): DesignConfig {
  return { ...templateValues(spec), ...asDesign(Object.entries(design ?? {})) };
}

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
  const titles = design?.sectionTitles && ownSectionTitles(design.sectionTitles);
  return pinDesign(
    asDesign(
      Object.entries({
        industry: design?.industry,
        sectionOrder: design?.sectionOrder,
        sectionTitles: titles && Object.keys(titles).length > 0 ? titles : undefined,
      }),
    ),
    spec,
  );
}

/** Nothing to reset: every value the panel sets is absent or the template's own. */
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
 * Undoes a reset: what the panel sets comes from `before`, with the headings the reset dropped;
 * the rest stays as it is now. Gives `current` itself when that is already what is on screen.
 */
export function restoreDesign(
  current: DesignConfig | undefined,
  before: DesignConfig,
  spec: TemplateStyleSpec,
): DesignConfig | undefined {
  const own = ownSectionTitles(before.sectionTitles ?? {});
  const dropped = Object.entries(before.sectionTitles ?? {}).filter(([key]) => !(key in own));
  const titles = { ...Object.fromEntries(dropped), ...current?.sectionTitles };
  const restored = asDesign([
    ...Object.entries(current ?? {}).filter(([key]) => isKept(key)),
    ...Object.entries(before).filter(([key]) => !isKept(key)),
    ['sectionTitles', Object.keys(titles).length > 0 ? titles : undefined],
  ]);
  return sorted(pinDesign(restored, spec)) === sorted(pinDesign(current, spec)) ? current : restored;
}

let steps = 0;

/** A history key no other change has, so that change is an undo step of its own. */
export const ownStepKey = () => `design:${++steps}`;
