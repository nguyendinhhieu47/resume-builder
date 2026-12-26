/**
 * @file proposal-undo.ts
 * @description Takes an applied AI proposal back: what it changed returns, what the person wrote
 * stays, also when they changed one letter of the AI's. The original is then listed on the card.
 */

import type { DesignConfig } from '../../../contracts/cv.contract.ts';
import { templateValues } from '../../../lib/pdf-engine/design-values.ts';
import { getTemplateSpec } from '../../../lib/pdf-engine/template-specs.ts';
import type { CvPart } from './cv-changes.ts';
import { isEqual, isObject, keysOf, type Obj } from './deep-equal.ts';
import { mergeChange, type Difference } from './merge-change.ts';

/** The parts a proposal changed, right before and right after it was applied. */
export interface ProposalUndo {
  before: CvPart;
  after: CvPart;
  /** Applied as the how-manieth in its chat. */
  order: number;
  /** Taken back; kept for what could not go back. */
  isUndone?: boolean;
}

const contentOf = (part: CvPart) => (part.content ?? {}) as Obj;

/** Only the parts that differ, so that a photo is not stored with every message. */
export function undoRecord(before: CvPart, after: CvPart, order = 1): ProposalUndo {
  const record: ProposalUndo = { before: {}, after: {}, order };
  if (before.templateId !== after.templateId) {
    record.before.templateId = before.templateId;
    record.after.templateId = after.templateId;
  }
  // With another template both are needed to tell what the page looked like.
  if (record.after.templateId || !isEqual(before.designConfig, after.designConfig)) {
    // A CV without settings of its own has empty ones: stored, a missing one would say nothing.
    record.before.designConfig = before.designConfig ?? {};
    record.after.designConfig = after.designConfig ?? {};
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

/** Takes a change back wherever `part` still says exactly what the change put there. */
export function undoProposal<T extends CvPart>(part: T, { before, after }: ProposalUndo): T {
  const result: T = { ...part };
  if (after.templateId !== undefined && after.templateId === part.templateId) result.templateId = before.templateId;
  if (before.designConfig || after.designConfig) {
    const set = (config?: object) => (config && Object.keys(config).length > 0 ? config : undefined);
    const [from, to, now] = [set(after.designConfig), set(before.designConfig), set(part.designConfig)];
    // Settings chosen since then need the base ones around them. With none left the result is an
    // empty object: a save skips undefined and would leave the AI's design in place.
    const own = (templateId = part.templateId) => templateValues(getTemplateSpec(templateId));
    const config = isEqual(from, now)
      ? to
      : mergeChange<object>(from ?? own(after.templateId), to ?? own(before.templateId), now ?? own(), 'undo');
    result.designConfig = ((isEqual(config, now ?? own()) ? now : config) ?? {}) as DesignConfig;
  }
  const [from, to, now] = [contentOf(after), contentOf(before), contentOf(part)];
  // Section by section, and personal details field by field: a record holds only those that changed.
  result.content = mergeChange(from, to, now, 'undo');
  return result;
}

/** Takes several changes back, the last one first. */
export const undoAll = <T extends CvPart>(part: T, records: readonly ProposalUndo[]): T =>
  [...records].sort((a, b) => b.order - a.order).reduce(undoProposal<T>, part);

/** Every place where `part` does not say what it said before the change. */
export function notBack(part: CvPart, { before, after }: ProposalUndo): Difference[] {
  const found: Difference[] = [];
  const look = (from: unknown, to: unknown, now: unknown, path: unknown[]) =>
    mergeChange(from, to, now, 'look', path, (difference) => found.push(difference));
  look(after.templateId, before.templateId, part.templateId, ['design', 'templateId']);
  look(after.designConfig, before.designConfig, part.designConfig, ['design']);
  look(contentOf(after), contentOf(before), contentOf(part), []);
  return found;
}
