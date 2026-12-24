/**
 * @file merge-change.ts
 * @description Carries one change over to a value that has moved on since: `to` minus `from`,
 * applied to `current`. Applying an AI proposal and undoing one are both this, with the two ends
 * swapped, so neither touches what the person typed elsewhere.
 */

type Obj = Record<string, unknown>;

export const isObject = (value: unknown): value is Obj =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Deep equality; a missing key and an undefined one are the same, as they are once stored. */
export function isEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => isEqual(item, b[i]));
  }
  if (!isObject(a) || !isObject(b)) return false;
  return keysOf(a, b).every((key) => isEqual(a[key], b[key]));
}

export const keysOf = (...objects: Obj[]): string[] => [...new Set(objects.flatMap((o) => Object.keys(o)))];

const idOf = (item: unknown): string | null =>
  isObject(item) && typeof item.id === 'string' && item.id !== '' ? item.id : null;

function haveOwnIds(items: readonly unknown[]): boolean {
  const ids = items.map(idOf);
  return !ids.includes(null) && new Set(ids).size === ids.length;
}

const withoutId = (item: unknown) => (isObject(item) ? { ...item, id: undefined } : item);

/** The longest run of equal items in both lists, as index pairs. */
function commonItems(from: readonly unknown[], to: readonly unknown[]): Array<[number, number]> {
  const length = Array.from({ length: from.length + 1 }, () => new Array<number>(to.length + 1).fill(0));
  const same = from.map((a) => to.map((b) => isEqual(a, b)));
  for (let i = from.length - 1; i >= 0; i--) {
    for (let j = to.length - 1; j >= 0; j--) {
      length[i][j] = same[i][j] ? length[i + 1][j + 1] + 1 : Math.max(length[i + 1][j], length[i][j + 1]);
    }
  }
  const pairs: Array<[number, number]> = [];
  for (let i = 0, j = 0; i < from.length && j < to.length; ) {
    if (same[i][j]) pairs.push([i++, j++]);
    else if (length[i + 1][j] >= length[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

/**
 * For each item of `to`, the index of the same item in `from`, or -1. Entries are the same by id;
 * lines of text by their words, or by standing between the same neighbours when they were reworded.
 */
export function matchItems(from: readonly unknown[], to: readonly unknown[]): number[] {
  const matches = new Array<number>(to.length).fill(-1);
  if (haveOwnIds(from) && haveOwnIds(to)) {
    const at = new Map(from.map((item, i) => [idOf(item), i]));
    to.forEach((item, j) => (matches[j] = at.get(idOf(item)) ?? -1));
    // Entries that only got another id.
    to.forEach((item, j) => {
      if (matches[j] >= 0) return;
      matches[j] = from.findIndex((old, i) => !matches.includes(i) && isEqual(withoutId(old), withoutId(item)));
    });
    return matches;
  }
  let [i, j] = [0, 0];
  for (const [nextI, nextJ] of [...commonItems(from, to), [from.length, to.length] as [number, number]]) {
    for (; i < nextI && j < nextJ; i++, j++) matches[j] = i;
    if (nextJ < to.length) matches[nextJ] = nextI;
    [i, j] = [nextI + 1, nextJ + 1];
  }
  return matches;
}

export const isIncreasing = (list: number[]) => list.every((n, i) => i === 0 || n > list[i - 1]);

/** Puts each of `extra` behind the nearest item that comes before it in `order`. */
function insertInOrder(keys: string[], extra: string[], order: string[]): string[] {
  const result = [...keys];
  for (const key of extra) {
    let at = order.indexOf(key) - 1;
    while (at >= 0 && !result.includes(order[at])) at--;
    result.splice(at < 0 ? 0 : result.indexOf(order[at]) + 1, 0, key);
  }
  return result;
}

interface MergeReport {
  /** Text at `current` was neither side of the change, and the change won. */
  overwritten: boolean;
}

function mergeLists(from: unknown[], to: unknown[], current: unknown[], report: MergeReport): unknown[] {
  // Every item gets the name of its counterpart in `from`, or its own when it has none.
  const name = (side: string) => (item: unknown, index: number, at: number) =>
    at >= 0 ? `=${at}` : idOf(item) ? `id:${idOf(item)}` : `${side}${index}`;
  const toMatch = matchItems(from, to);
  const currentMatch = matchItems(from, current);
  const toKeys = to.map((item, i) => name('to')(item, i, toMatch[i]));
  const currentKeys = current.map((item, i) => name('current')(item, i, currentMatch[i]));
  const toByKey = new Map(toKeys.map((key, i) => [key, to[i]]));
  const currentByKey = new Map(currentKeys.map((key, i) => [key, current[i]]));

  const removed = new Set(from.map((_, i) => `=${i}`).filter((key) => !toByKey.has(key)));
  for (const key of removed) {
    if (currentByKey.has(key) && !isEqual(currentByKey.get(key), from[+key.slice(1)])) report.overwritten = true;
  }
  const kept = currentKeys.filter((key) => !removed.has(key));
  const added = toKeys.filter((key) => !key.startsWith('=') && !currentByKey.has(key));
  const isReordered = !isIncreasing(toMatch.filter((i) => i >= 0));
  const keys = isReordered
    ? insertInOrder(
        toKeys.filter((key) => added.includes(key) || currentByKey.has(key)),
        kept.filter((key) => !toByKey.has(key)),
        currentKeys,
      )
    : insertInOrder(kept, added, toKeys);

  return keys.map((key) => {
    if (!currentByKey.has(key)) return toByKey.get(key);
    if (!key.startsWith('=') || !toByKey.has(key)) return currentByKey.get(key);
    return merge(from[+key.slice(1)], toByKey.get(key), currentByKey.get(key), report);
  });
}

function merge(from: unknown, to: unknown, current: unknown, report: MergeReport): unknown {
  if (isEqual(from, current)) return to;
  if (isEqual(from, to) || isEqual(to, current)) return current;
  if (isObject(from) && isObject(to) && isObject(current)) {
    const result: Obj = { ...current };
    for (const key of keysOf(from, to)) {
      const value = merge(from[key], to[key], current[key], report);
      if (value === undefined) delete result[key];
      else result[key] = value;
    }
    return result;
  }
  if (Array.isArray(from) && Array.isArray(to) && Array.isArray(current)) {
    return mergeLists(from, to, current, report);
  }
  report.overwritten = true;
  return to;
}

export function mergeChange<T>(from: T, to: T, current: T): { value: T; overwritten: boolean } {
  const report: MergeReport = { overwritten: false };
  return { value: merge(from, to, current, report) as T, overwritten: report.overwritten };
}
