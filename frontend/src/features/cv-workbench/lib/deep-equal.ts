/**
 * @file deep-equal.ts
 * @description Compares pieces of a CV by their content.
 */

export type Obj = Record<string, unknown>;

export const isObject = (value: unknown): value is Obj =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const keysOf = (...objects: Obj[]): string[] => [...new Set(objects.flatMap((o) => Object.keys(o)))];

/** Deep equality; a missing key and an undefined one are the same, as they are once stored. */
export function isEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => isEqual(item, b[i]));
  }
  if (!isObject(a) || !isObject(b)) return false;
  return keysOf(a, b).every((key) => isEqual(a[key], b[key]));
}
