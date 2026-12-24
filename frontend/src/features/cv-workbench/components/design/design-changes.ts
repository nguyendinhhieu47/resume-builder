/**
 * What the design panel changes in a CV's design. A key that is absent follows the template.
 * The server replaces the whole design with what it is sent, and `undefined` is not sent at all,
 * so these always give an object (possibly `{}`) once there was something to change.
 */

import type { DesignConfig, ResumeSectionOrderKey } from '../../../../contracts/cv.contract.ts';
import { isBuiltInDefaultSectionTitle } from '../../../../lib/resume-presets.ts';

/** `undefined` removes the key. */
export type DesignPatch = { [K in keyof DesignConfig]?: DesignConfig[K] | undefined };

/** Set in the editor, not in this panel: resetting the design leaves them alone. */
const KEPT_KEYS = ['industry', 'sectionOrder', 'sectionTitles'] as const;

const isKept = (key: string) => (KEPT_KEYS as readonly string[]).includes(key);

/** The stored type calls some keys required, but a new CV is stored as `{}`. */
const asDesign = (entries: [string, unknown][]) =>
  Object.fromEntries(entries.filter(([, value]) => value !== undefined)) as DesignConfig;

/** The design with the patch applied, or the very same object when that changes nothing. */
export function patchDesign(design: DesignConfig | undefined, patch: DesignPatch): DesignConfig | undefined {
  const current: Record<string, unknown> = design ?? {};
  if (Object.entries(patch).every(([key, value]) => current[key] === value)) return design;
  return asDesign(Object.entries({ ...current, ...patch }));
}

/** Section headings the person typed; the default ones of a language would stay in that language. */
export function ownSectionTitles(titles: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(titles).filter(
      ([key, title]) => title && !isBuiltInDefaultSectionTitle(key as ResumeSectionOrderKey, title),
    ),
  );
}

export function resetDesign(design: DesignConfig | undefined): DesignConfig {
  const titles = design?.sectionTitles && ownSectionTitles(design.sectionTitles);
  return asDesign(
    Object.entries({
      industry: design?.industry,
      sectionOrder: design?.sectionOrder,
      sectionTitles: titles && Object.keys(titles).length > 0 ? titles : undefined,
    }),
  );
}

export function isDesignDefault(design: DesignConfig | undefined): boolean {
  return Object.entries(design ?? {}).every(([key, value]) => isKept(key) || value === undefined);
}

/** Undoes a reset: what the panel sets comes from `before`, the rest stays as it is now. */
export function restoreDesign(current: DesignConfig | undefined, before: DesignConfig | undefined): DesignConfig {
  return asDesign([
    ...Object.entries(current ?? {}).filter(([key]) => isKept(key)),
    ...Object.entries(before ?? {}).filter(([key]) => !isKept(key)),
  ]);
}
