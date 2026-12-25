/**
 * @file merge-change.ts
 * @description Carries one change over to a value that has moved on since: `to` minus `from`,
 * applied to `current`. Applying an AI proposal and undoing one are both this, with the two ends
 * swapped, so neither touches what the person typed elsewhere.
 */

import { isEqual, isObject, keysOf, type Obj } from './deep-equal.ts';
import { idOf, isIncreasing, matchItems, matchSurely } from './match-items.ts';

/**
 * What happens where `current` is no longer `from`.
 * `apply`: the change wins; the person sees it in the preview first.
 * `undo`: `current` stays, whether one letter differs or all of it.
 * `look`: nothing changes anywhere; every place that is not `to` is reported.
 */
export type MergeMode = 'apply' | 'undo' | 'look';

/** A place that is not as it is in `to`. */
export interface Difference {
  /** Keys, and for the items of a list the item itself. */
  path: unknown[];
  from: unknown;
  to: unknown;
  current: unknown;
}

interface Merge {
  mode: MergeMode;
  report: (difference: Difference) => void;
}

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

function mergeLists(from: unknown[], to: unknown[], current: unknown[], how: Merge, path: unknown[]): unknown[] {
  const { mode, report } = how;
  // Every item gets the name of its counterpart in `from`, or its own when it has none.
  const toMatch = matchItems(from, to);
  const toKeys = to.map((item, i) => (toMatch[i] >= 0 ? `=${toMatch[i]}` : idOf(item) ? `id:${idOf(item)}` : `to${i}`));
  const toByKey = new Map(toKeys.map((key, i) => [key, to[i]]));

  const becomes: unknown[] = [];
  toMatch.forEach((at, i) => {
    if (at >= 0) becomes[at] = to[i];
  });
  const currentMatch = mode === 'apply' ? matchItems(from, current) : matchSurely(from, current, becomes);
  const taken = new Set<string>();
  const currentKeys = current.map((item, i) => {
    if (currentMatch[i] >= 0) return `=${currentMatch[i]}`;
    if (idOf(item)) return `id:${idOf(item)}`;
    // An item that the change adds may be there already.
    const same = toKeys.find((key) => key.startsWith('to') && !taken.has(key) && isEqual(toByKey.get(key), item));
    if (same) taken.add(same);
    return same ?? `current${i}`;
  });
  const currentByKey = new Map(currentKeys.map((key, i) => [key, current[i]]));

  const mergeItem = (key: string): unknown => {
    const now = currentByKey.get(key);
    if (!key.startsWith('=') || !toByKey.has(key)) return now;
    return merge(from[+key.slice(1)], toByKey.get(key), now, how, [...path, toByKey.get(key)]);
  };
  if (mode === 'look') {
    currentKeys.forEach(mergeItem);
    toKeys.forEach((key, i) => {
      const old = from[toMatch[i]];
      if (!currentByKey.has(key) && !(toMatch[i] >= 0 && isEqual(old, to[i]))) report({ path: [...path, to[i]], from: old, to: to[i], current: undefined });
    });
    from.forEach((old, i) => {
      const now = currentByKey.get(`=${i}`);
      if (!(i in becomes) && now !== undefined) report({ path: [...path, now], from: old, to: undefined, current: now });
    });
    return current;
  }

  const isRemoved = (key: string) => {
    if (!key.startsWith('=') || toByKey.has(key)) return false;
    return mode === 'apply' || isEqual(from[+key.slice(1)], currentByKey.get(key));
  };
  const kept = currentKeys.filter((key) => !isRemoved(key));
  const added = toKeys.filter((key) => !key.startsWith('=') && !currentByKey.has(key));
  const isReordered = !isIncreasing(toMatch.filter((i) => i >= 0)) &&
    // An order the person chose since then stays as well.
    (mode === 'apply' || isIncreasing(currentMatch.filter((i) => i >= 0)));
  const keys = isReordered
    ? insertInOrder(
        toKeys.filter((key) => added.includes(key) || currentByKey.has(key)),
        kept.filter((key) => !toByKey.has(key)),
        currentKeys,
      )
    : insertInOrder(kept, added, toKeys);
  return keys.map((key) => (currentByKey.has(key) ? mergeItem(key) : toByKey.get(key)));
}

function merge(from: unknown, to: unknown, current: unknown, how: Merge, path: unknown[]): unknown {
  if (isEqual(from, to) || isEqual(to, current)) return current;
  if (how.mode !== 'look' && isEqual(from, current)) return to;
  if (isObject(from) && isObject(to) && isObject(current)) {
    const result: Obj = { ...current };
    for (const key of keysOf(from, to)) {
      const value = merge(from[key], to[key], current[key], how, [...path, key]);
      if (value === undefined) delete result[key];
      else result[key] = value;
    }
    return result;
  }
  if (Array.isArray(from) && Array.isArray(to) && Array.isArray(current)) return mergeLists(from, to, current, how, path);
  if (how.mode === 'apply') return to;
  how.report({ path, from, to, current });
  return current;
}

export function mergeChange<T>(from: T, to: T, current: T, mode: MergeMode, path: unknown[] = [], report: Merge['report'] = () => {}): T {
  return merge(from, to, current, { mode, report }, path) as T;
}
