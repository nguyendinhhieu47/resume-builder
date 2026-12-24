/**
 * @file proposal-undo.ts
 * @description Takes an applied AI proposal back: what it changed returns, what the person wrote
 * stays. Where they edited the AI's own words the original returns; words of their own stay, and
 * the original is then listed on the proposal's card.
 */

import type { CvDetail, DesignConfig } from '../../../contracts/cv.contract.ts';
import { DESIGN_BASE } from './ai-proposal-applier.ts';
import type { CvPart } from './cv-changes.ts';
import { isEqual, isObject, keysOf, type Obj } from './deep-equal.ts';
import { mergeChange, type MergeMode } from './merge-change.ts';

/** The parts a proposal changed, right before and right after it was applied. */
export interface ProposalUndo {
  before: CvPart;
  after: CvPart;
  /** Applied as the how-manieth in its chat. */
  order?: number;
}

const contentOf = (part: CvPart) => (part.content ?? {}) as Obj;

/** Only the parts that differ, so that a photo is not stored with every message. */
export function undoRecord(before: CvPart, after: CvPart): ProposalUndo {
  const record: ProposalUndo = { before: {}, after: {} };
  if (before.templateId !== after.templateId) {
    record.before.templateId = before.templateId;
    record.after.templateId = after.templateId;
  }
  // With another template both are needed to tell what the page looked like.
  if (record.after.templateId || !isEqual(before.designConfig, after.designConfig)) {
    record.before.designConfig = before.designConfig;
    record.after.designConfig = after.designConfig;
  }
  const [old, next] = [contentOf(before), contentOf(after)];
  for (const section of keysOf(old, next)) {
    if (isEqual(old[section], next[section])) continue;
    let [from, to] = [old[section], next[section]];
    if (isObject(from) && isObject(to)) {
      const [a, b] = [from, to];
      const fields = keysOf(a, b).filter((key) => !isEqual(a[key], b[key]));
      const pick = (o: Obj) => Object.fromEntries(fields.map((key) => [key, o[key]]));
      [from, to] = [pick(a), pick(b)];
    }
    record.before.content = { ...record.before.content, [section]: from };
    record.after.content = { ...record.after.content, [section]: to };
  }
  return record;
}

interface Carried<T> {
  part: T;
  overwritten: boolean;
}

/** Carries the change between two states of some parts over to `current`. */
function carry<T extends CvPart>(current: T, from: CvPart, to: CvPart, mode: MergeMode): Carried<T> {
  let overwritten = false;
  const merge = (a: unknown, b: unknown, now: unknown, how = mode): unknown => {
    const merged = mergeChange(a, b, now, how);
    overwritten ||= merged.overwritten;
    return merged.value;
  };
  // A choice is not an edited version of another one: the person's own always stays.
  const choice = mode === 'undo' ? 'keep' : mode;
  const part: T = { ...current };
  if (from.templateId !== undefined && to.templateId !== undefined) {
    part.templateId = merge(from.templateId, to.templateId, current.templateId, choice) as string;
  }
  if (from.designConfig || to.designConfig) {
    const set = (config?: object) => (config && Object.keys(config).length > 0 ? config : undefined);
    const [a, b, now] = [set(from.designConfig), set(to.designConfig), set(current.designConfig)];
    // Settings chosen since then need the base ones around them. With none left the result is an
    // empty object: a save skips undefined and would leave the AI's design in place.
    const isWhole = isEqual(a, now) || isEqual(b, now);
    const next = isWhole ? b : merge(a ?? DESIGN_BASE, b ?? DESIGN_BASE, now ?? DESIGN_BASE, choice);
    part.designConfig = ((isEqual(next, now ?? DESIGN_BASE) ? now : next) ?? {}) as DesignConfig;
  }
  const [old, next] = [contentOf(from), contentOf(to)];
  const content = { ...contentOf(current) };
  for (const section of keysOf(old, next)) {
    // Personal details are recorded field by field; compared as a whole they never match.
    content[section] = merge(old[section], next[section], content[section]);
  }
  part.content = content as T['content'];
  return { part, overwritten };
}

export interface Undone {
  cv: CvDetail;
  /** An edit the person made to the AI's words was replaced by the original. */
  overwritten: boolean;
}

export function undoProposal(cv: CvDetail, { before, after }: ProposalUndo): Undone {
  const { part, overwritten } = carry(cv, after, before, 'undo');
  return { cv: part, overwritten };
}

/** The parts of `change` that `other` has as well, or null when there are none. */
function sharedPart(change: ProposalUndo, other: ProposalUndo): ProposalUndo | null {
  const has = (key: 'templateId' | 'designConfig') => other.before[key] !== undefined || other.after[key] !== undefined;
  const [old, next] = [contentOf(other.before), contentOf(other.after)];
  const pick = (part: CvPart): CvPart => {
    const picked: CvPart = {};
    if (has('templateId')) picked.templateId = part.templateId;
    if (has('designConfig')) picked.designConfig = part.designConfig;
    picked.content = Object.fromEntries(Object.entries(contentOf(part)).flatMap(([section, value]) => {
      if (!(section in old) && !(section in next)) return [];
      if (!isObject(value)) return [[section, value]];
      const fields = [old[section], next[section]].flatMap((v) => (isObject(v) ? Object.keys(v) : []));
      return [[section, Object.fromEntries(Object.entries(value).filter(([key]) => fields.includes(key)))]];
    }));
    return picked;
  };
  const shared = { ...change, before: pick(change.before), after: pick(change.after) };
  return isEqual(shared.before, shared.after) ? null : shared;
}

/** `part` as it was right after a change: that has the whole of each list, with what was typed until then. */
function rightAfter(part: CvPart, { after }: ProposalUndo): CvPart {
  const content = { ...contentOf(part) };
  for (const [section, value] of Object.entries(contentOf(after))) {
    const old = content[section];
    content[section] = isObject(value) && isObject(old) ? { ...old, ...value } : value;
  }
  return { ...part, ...after, content };
}

/**
 * What undoing a proposal takes the CV from and to, when later ones were applied on top of it. Its
 * text may be inside theirs: "shorter still" replaces the whole of it. So the later ones are taken
 * back in thought, then this one, and then they are put on again where they still fit.
 * `overwritten`: an edit that a later proposal took up goes with it.
 */
export function undoBelow(undo: ProposalUndo, later: readonly ProposalUndo[]): ProposalUndo & { overwritten: boolean } {
  const above = later.flatMap((change) => sharedPart(change, undo) ?? []);
  if (above.length === 0) return { ...undo, overwritten: false };
  const now = above.reduce(rightAfter, undo.after);
  const bare = above.reduceRight((part, change) => carry(part, change.after, change.before, 'undo').part, now);
  const { part: original, overwritten } = carry(bare, undo.after, undo.before, 'undo');
  const before = above.reduce((part, change) => carry(part, change.before, change.after, 'keep').part, original);
  return { before, after: now, overwritten };
}

/** The records of the later proposals once this one is gone: none leads back to its text. */
export function withoutUndone(undo: ProposalUndo, later: readonly ProposalUndo[]): ProposalUndo[] {
  return later.map((change, i) => {
    const shared = sharedPart(undoBelow(undo, later.slice(0, i)), change);
    if (!shared) return change;
    const before = carry(change.before, shared.after, shared.before, 'undo').part;
    // Only where it still fits, as in `undoBelow`: this is what the CV has now.
    return { ...change, before, after: carry(before, change.before, change.after, 'keep').part };
  });
}
