/**
 * @file merge-change.ts
 * @description Carries one change over to a value that has moved on since: `to` minus `from`,
 * applied to `current`. Applying an AI proposal and undoing one are both this, with the two ends
 * swapped, so neither touches what the person typed elsewhere.
 */

import { isEqual, isObject, keysOf, type Obj } from './deep-equal.ts';
import { editedFrom, idOf, isIncreasing, matchItems, matchSurely } from './match-items.ts';

/**
 * What happens where `current` is no longer `from`.
 * `apply`: the change wins; the person sees it in the preview first.
 * `undo`: the change wins over an edit of `from`; text of another origin stays.
 * `keep`: `current` always stays.
 */
export type MergeMode = 'apply' | 'undo' | 'keep';

interface MergeReport {
  mode: MergeMode;
  /** An edit of `from` was replaced. */
  overwritten: boolean;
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

/** Whether the change goes through at a place where `current` is not `from`. */
function wins(from: unknown, to: unknown, current: unknown, { mode }: MergeReport): boolean {
  return mode === 'apply' || (mode === 'undo' && editedFrom(from, current, to) > 0);
}

function mergeLists(from: unknown[], to: unknown[], current: unknown[], report: MergeReport): unknown[] {
  // Every item gets the name of its counterpart in `from`, or its own when it has none.
  const toMatch = matchItems(from, to);
  const toKeys = to.map((item, i) => (toMatch[i] >= 0 ? `=${toMatch[i]}` : idOf(item) ? `id:${idOf(item)}` : `to${i}`));
  const toByKey = new Map(toKeys.map((key, i) => [key, to[i]]));

  const becomes: unknown[] = [];
  toMatch.forEach((at, i) => {
    if (at >= 0) becomes[at] = to[i];
  });
  const currentMatch = report.mode === 'apply'
    ? matchItems(from, current)
    : matchSurely(from, current, becomes, report.mode === 'undo');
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

  const removed = new Set(from.map((_, i) => `=${i}`).filter((key) => !toByKey.has(key)));
  for (const key of removed) {
    const [old, now] = [from[+key.slice(1)], currentByKey.get(key)];
    if (!currentByKey.has(key) || isEqual(now, old)) continue;
    if (wins(old, undefined, now, report)) report.overwritten = true;
    else removed.delete(key);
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
  if (wins(from, to, current, report)) {
    report.overwritten = true;
    return to;
  }
  return current;
}

export function mergeChange<T>(from: T, to: T, current: T, mode: MergeMode = 'apply'): { value: T; overwritten: boolean } {
  const report: MergeReport = { mode, overwritten: false };
  return { value: merge(from, to, current, report) as T, overwritten: report.overwritten };
}
