/**
 * @file read-design-config.ts
 * @description Reads design settings from outside. A setting that cannot be drawn is left out, and
 * the template's own value takes its place; the others stay.
 */

import { DesignConfigSchema, type DesignConfig } from '../contracts/cv.contract.ts';

const isRecord = (raw: unknown): raw is Record<string, unknown> =>
  typeof raw === 'object' && raw !== null && !Array.isArray(raw);

/** Only the settings that are given: the contract's defaults are not added. */
export function readDesignConfig(raw: unknown): DesignConfig | undefined {
  if (!isRecord(raw)) return undefined;
  const design: Record<string, unknown> = {};
  for (const [key, schema] of Object.entries(DesignConfigSchema.shape)) {
    let value = raw[key];
    if (value === undefined) continue;
    // One bad entry does not take the others with it.
    if (key === 'sectionOrder' && Array.isArray(value)) {
      value = value.filter((entry) => schema.safeParse([entry]).success);
    } else if (key === 'sectionTitles' && isRecord(value)) {
      value = Object.fromEntries(Object.entries(value).filter(([, title]) => typeof title === 'string'));
    }
    const read = schema.safeParse(value);
    if (read.success) design[key] = read.data;
  }
  return design as DesignConfig;
}
