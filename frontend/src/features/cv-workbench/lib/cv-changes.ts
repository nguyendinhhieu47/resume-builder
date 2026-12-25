/**
 * @file cv-changes.ts
 * @description Lists every difference between two states of a CV, for a person to read. Nothing is
 * shortened or left out, except ids, which nobody sees.
 */

import { entryForAi } from './ai-content.ts';
import { isEqual, isObject, keysOf, type Obj } from './deep-equal.ts';
import { isIncreasing, matchItems } from './match-items.ts';

/** `original`: what was there before, by itself. */
export type ChangeKind = 'changed' | 'added' | 'removed' | 'moved' | 'original';

export interface ChangeRow {
  /** The key under `workbench.ai.fields`. */
  field: string;
  kind: ChangeKind;
  before?: unknown;
  after?: unknown;
}

export interface ChangeGroup {
  /** The key under `workbench.ai.sections`. */
  section: string;
  /** What the entry is called in the CV. */
  entry?: string;
  kind: ChangeKind;
  rows: ChangeRow[];
}

/** The parts of a CV a proposal can change. */
export interface CvPart {
  templateId?: string;
  designConfig?: object;
  content?: object;
}

/** Lists of sentences are compared line by line; short words are shown as one line. */
const LINE_LISTS = new Set(['highlights', 'paragraphs']);

export const isBlank = (value: unknown): boolean =>
  value === undefined || value === null || value === '' || value === false ||
  (Array.isArray(value) && value.length === 0) || (isObject(value) && Object.values(value).every(isBlank));

const looksSame = (a: unknown, b: unknown) => (isBlank(a) && isBlank(b)) || isEqual(a, b);

const ENTRY_NAMES = [
  ['position', 'company'], ['position', 'organization'], ['degree', 'institution'],
  ['title', 'issuer'], ['title', 'awarder'], ['name'], ['language'], ['network'], ['title'],
];

export function entryName(entry: unknown): string | undefined {
  if (!isObject(entry)) return undefined;
  const keys = ENTRY_NAMES.find((names) => names.every((key) => key in entry)) ?? [];
  return keys.map((key) => entry[key]).filter((v) => typeof v === 'string' && v.trim() !== '').join(' – ') || undefined;
}

function scalarRow(field: string, before: unknown, after: unknown): ChangeRow {
  // "No" is an answer too; only a value that was never there is an addition.
  if (isBlank(before) && typeof after !== 'boolean') return { field, kind: 'added', after };
  if (isBlank(after) && typeof before !== 'boolean') return { field, kind: 'removed', before };
  return { field, kind: 'changed', before: before ?? false, after: after ?? false };
}

function lineRows(field: string, before: unknown[], after: unknown[]): ChangeRow[] {
  const matches = matchItems(before, after);
  const rows: ChangeRow[] = [];
  before.forEach((line, i) => {
    if (!matches.includes(i) && !isBlank(line)) rows.push({ field, kind: 'removed', before: line });
  });
  after.forEach((line, j) => {
    if (matches[j] < 0 && !isBlank(line)) rows.push({ field, kind: 'added', after: line });
    if (matches[j] >= 0 && !looksSame(before[matches[j]], line)) rows.push(scalarRow(field, before[matches[j]], line));
  });
  const order = matches.filter((i) => i >= 0);
  if (!isIncreasing(order)) {
    const lines = (indexes: number[]) => indexes.map((i) => before[i]);
    rows.push({ field, kind: 'moved', before: lines([...order].sort((a, b) => a - b)), after: lines(order) });
  }
  return rows;
}

export function changedRows(before: Obj, after: Obj): ChangeRow[] {
  return keysOf(before, after).flatMap((field) => {
    if (field === 'id' || looksSame(before[field], after[field])) return [];
    if (LINE_LISTS.has(field)) {
      return lineRows(field, (before[field] as unknown[]) ?? [], (after[field] as unknown[]) ?? []);
    }
    return [scalarRow(field, before[field], after[field])];
  });
}

/** An end date that the CV kept to itself comes into view when the job is no longer the current one. */
const beforeOf = (old: Obj, entry: Obj): Obj => (entry.isCurrentRole ? old : entryForAi(old));

function listGroups(section: string, before: unknown[], after: unknown[]): ChangeGroup[] {
  const matches = matchItems(before, after);
  const groups: ChangeGroup[] = [];
  before.forEach((entry, i) => {
    if (!matches.includes(i)) groups.push({ section, entry: entryName(entry), kind: 'removed', rows: [] });
  });
  after.forEach((entry, j) => {
    const old = (matches[j] < 0 ? {} : before[matches[j]]) as Obj;
    const rows = changedRows(beforeOf(old, entry as Obj), entry as Obj);
    if (matches[j] < 0) groups.push({ section, entry: entryName(entry), kind: 'added', rows });
    else if (rows.length > 0) groups.push({ section, entry: entryName(entry) ?? entryName(old), kind: 'changed', rows });
  });
  const order = matches.filter((i) => i >= 0);
  if (!isIncreasing(order)) {
    const names = (indexes: number[]) => indexes.map((i) => entryName(before[i]) ?? '…');
    const row: ChangeRow = {
      field: 'order', kind: 'moved', before: names([...order].sort((a, b) => a - b)), after: names(order),
    };
    groups.push({ section, kind: 'moved', rows: [row] });
  }
  return groups;
}

export function describeChanges(before: CvPart, after: CvPart): ChangeGroup[] {
  const groups: ChangeGroup[] = [];
  const design = changedRows(
    { templateId: before.templateId, ...before.designConfig },
    { templateId: after.templateId, ...after.designConfig },
  );
  if (design.length > 0) groups.push({ section: 'design', kind: 'changed', rows: design });

  const [old, next] = [(before.content ?? {}) as Obj, (after.content ?? {}) as Obj];
  for (const section of keysOf(old, next)) {
    if (looksSame(old[section], next[section])) continue;
    if (section === 'personalInfo') {
      const rows = changedRows((old[section] as Obj) ?? {}, (next[section] as Obj) ?? {});
      if (rows.length > 0) groups.push({ section, kind: 'changed', rows });
    } else {
      groups.push(...listGroups(section, (old[section] as unknown[]) ?? [], (next[section] as unknown[]) ?? []));
    }
  }
  return groups;
}

const rowCount = (groups: ChangeGroup[]) => groups.reduce((sum, { rows }) => sum + Math.max(1, rows.length), 0);

/** The first changes, whole entries at a time, and how many changes there are in all. */
export function firstChanges(groups: ChangeGroup[], limit: number): { shown: ChangeGroup[]; total: number } {
  let end = 1;
  while (end < groups.length && rowCount(groups.slice(0, end + 1)) <= limit) end++;
  return { shown: groups.slice(0, end), total: rowCount(groups) };
}
