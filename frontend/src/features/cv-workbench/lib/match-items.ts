/**
 * @file match-items.ts
 * @description Finds the same item in two versions of a list, and tells whether a text was made
 * from another one. Lines and skills have no ids, so their words are all there is to go by.
 */

import { isEqual, isObject } from './deep-equal.ts';

export const idOf = (item: unknown): string | null =>
  isObject(item) && typeof item.id === 'string' && item.id !== '' ? item.id : null;

export function haveOwnIds(items: readonly unknown[]): boolean {
  const ids = items.map(idOf);
  return !ids.includes(null) && new Set(ids).size === ids.length;
}

const withoutId = (item: unknown) => (isObject(item) ? { ...item, id: undefined } : item);

/** The words of an item; ids and settings such as dates being current say nothing about it. */
function wordsOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(wordsOf).join(' ');
  return isObject(value) ? wordsOf(Object.entries(value).map(([key, item]) => (key === 'id' ? '' : item))) : '';
}

/** Every two neighbouring letters: also works for languages that put no spaces between words. */
function pairsOf(value: unknown): Map<string, number> {
  const words = ` ${wordsOf(value).toLowerCase().replace(/\s+/g, ' ').trim()} `;
  const pairs = new Map<string, number>();
  for (let i = 0; words.trim() !== '' && i < words.length - 1; i++) {
    const pair = words.slice(i, i + 2);
    pairs.set(pair, (pairs.get(pair) ?? 0) + 1);
  }
  return pairs;
}

/** `within`: how much of the shorter text is in the longer one. `alike`: how much both share. */
function compare(a: unknown, b: unknown): { within: number; alike: number } {
  const [left, right] = [pairsOf(a), pairsOf(b)];
  const size = (pairs: Map<string, number>) => [...pairs.values()].reduce((sum, n) => sum + n, 0);
  const [m, n] = [size(left), size(right)];
  if (m === 0 || n === 0) return { within: 0, alike: 0 };
  let shared = 0;
  for (const [pair, count] of left) shared += Math.min(count, right.get(pair) ?? 0);
  return { within: shared / Math.min(m, n), alike: (2 * shared) / (m + n) };
}

const ENOUGH = 0.6;
/** So much alike that the place does not matter. */
const PLAIN = 0.7;

/**
 * How surely `text` is an edited version of `source`: 0 when it is not, or when it is no closer to
 * `source` than to `other`.
 */
export function editedFrom(source: unknown, text: unknown, other?: unknown): number {
  const { within, alike } = compare(source, text);
  return within >= ENOUGH && alike > compare(other, text).alike ? alike : 0;
}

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

/** Fills in the equal items, wherever they stand; those in the same order come first. */
function matchEqual(from: readonly unknown[], to: readonly unknown[], matches: number[]): Array<[number, number]> {
  const inOrder = commonItems(from, to);
  for (const [i, j] of inOrder) matches[j] = i;
  to.forEach((item, j) => {
    if (matches[j] < 0) matches[j] = from.findIndex((old, i) => !matches.includes(i) && isEqual(old, item));
  });
  return inOrder;
}

/** Pairs the best fit first. */
function matchBest(from: readonly unknown[], to: readonly unknown[], matches: number[], score: (i: number, j: number) => number): void {
  const pairs: Array<[number, number, number]> = [];
  to.forEach((_, j) => {
    if (matches[j] < 0) from.forEach((__, i) => !matches.includes(i) && pairs.push([score(i, j), i, j]));
  });
  for (const [value, i, j] of pairs.sort((a, b) => b[0] - a[0])) {
    if (value > 0 && matches[j] < 0 && !matches.includes(i)) matches[j] = i;
  }
}

function matchIds(from: readonly unknown[], to: readonly unknown[]): number[] {
  const at = new Map(from.map((item, i) => [idOf(item), i]));
  const matches = to.map((item) => at.get(idOf(item)) ?? -1);
  // Entries that only got another id.
  to.forEach((item, j) => {
    if (matches[j] >= 0) return;
    matches[j] = from.findIndex((old, i) => !matches.includes(i) && isEqual(withoutId(old), withoutId(item)));
  });
  return matches;
}

/**
 * For each item of `to`, the index of the same item in `from`, or -1: by id, else by the same
 * (or nearly) words wherever they stand, else by standing between the same neighbours.
 */
export function matchItems(from: readonly unknown[], to: readonly unknown[]): number[] {
  if (haveOwnIds(from) && haveOwnIds(to)) return matchIds(from, to);
  const matches = new Array<number>(to.length).fill(-1);
  const inOrder = matchEqual(from, to, matches);
  matchBest(from, to, matches, (a, b) => {
    const { alike } = compare(from[a], to[b]);
    return alike >= PLAIN ? alike : 0;
  });
  let [i, j] = [0, 0];
  for (const [nextI, nextJ] of [...inOrder, [from.length, to.length] as [number, number]]) {
    while (i < nextI && j < nextJ) {
      if (matches.includes(i)) i++;
      else if (matches[j] >= 0) j++;
      else matches[j++] = i++;
    }
    [i, j] = [nextI + 1, nextJ + 1];
  }
  matchBest(from, to, matches, (a, b) => editedFrom(from[a], to[b]));
  return matches;
}

/**
 * Like `matchItems`, but only where it is sure: a line that merely stands where another one was
 * can be a new one. `others` holds what each item of `from` is about to become.
 */
export function matchSurely(from: readonly unknown[], to: readonly unknown[], others: readonly unknown[], byLikeness: boolean): number[] {
  if (haveOwnIds(from) && haveOwnIds(to)) return matchIds(from, to);
  const matches = new Array<number>(to.length).fill(-1);
  matchEqual(from, to, matches);
  // What it is about to become can already be there.
  to.forEach((item, j) => {
    if (matches[j] < 0) matches[j] = others.findIndex((other, i) => i in others && !matches.includes(i) && isEqual(other, item));
  });
  if (byLikeness) matchBest(from, to, matches, (i, j) => editedFrom(from[i], to[j], others[i]));
  return matches;
}

export const isIncreasing = (list: number[]) => list.every((n, i) => i === 0 || n > list[i - 1]);
