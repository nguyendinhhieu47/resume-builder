/**
 * @file ai-proposal.ts
 * @description What an AI proposal does to the CV as it is now, and how to take it back. The
 * preview is computed from the very change that is applied, so the two cannot disagree.
 */

import type { AiProposedChange } from '../../../contracts/ai.contract.ts';
import { CoverLetterContentSchema, type CoverLetterContent } from '../../../contracts/cover-letter.contract.ts';
import { CvContentSchema, DesignConfigSchema, type CvDetail, type DesignConfig } from '../../../contracts/cv.contract.ts';
import { JobStatusSchema, type JobStatus } from '../../../contracts/job-tracker.contract.ts';
import { getTemplateSpec } from '../../../lib/pdf-engine/template-specs.ts';
import { applyContentPatchToCv, applyDesignPatchToCv, DESIGN_BASE } from './ai-proposal-applier.ts';
import { changedRows, describeChanges, type ChangeGroup, type ChangeRow, type CvPart } from './cv-changes.ts';
import { isEqual, isObject, keysOf, mergeChange } from './merge-change.ts';
import { RESUME_TEMPLATES } from './templates.ts';

type Obj = Record<string, unknown>;

/** The parts the proposal changed, right before and right after it was applied. */
export interface ProposalUndo {
  before: CvPart;
  after: CvPart;
}

export interface ChatProposal extends AiProposedChange {
  undo?: ProposalUndo;
}

/**
 * `nothing`: the CV already says so. `invalid`: it cannot be applied as it is.
 * An applied change that the editor's own undo took back is `pending` again.
 */
export type ProposalState = 'pending' | 'applied' | 'rejected' | 'nothing' | 'invalid';

export interface ProposalView {
  state: ProposalState;
  canUndo: boolean;
  changes: ChangeGroup[];
}

const partOf = ({ templateId, designConfig, content }: CvDetail): CvPart => ({
  templateId, designConfig: designConfig ?? {}, content,
});

/** The settings the page is drawn with: those that are not set come from the template. */
function asDrawn(part: CvPart, templateId: string): CvPart {
  if (!part.designConfig && !part.templateId) return part;
  const { defaultBaseFontSize, defaultMarginMm } = getTemplateSpec(part.templateId ?? templateId);
  const fromTemplate = { ...DESIGN_BASE, fontSize: defaultBaseFontSize, marginMm: defaultMarginMm };
  return { ...part, designConfig: { ...fromTemplate, ...part.designConfig } };
}

const changesBetween = (before: CvPart, after: CvPart, { templateId }: CvDetail) =>
  describeChanges(asDrawn(before, templateId), asDrawn(after, templateId));

/**
 * The value when it fits its schema. A CV may hold an unfinished email or an old id, so a wrong
 * format alone is no reason to refuse; a wrong shape would break the editor.
 */
function checked(schema: { safeParse: (v: unknown) => { success: boolean; data?: unknown; error?: { issues: Array<{ code: string }> } } }, value: unknown): unknown {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  return result.error?.issues.every((issue) => issue.code === 'invalid_format') ? value : undefined;
}

function contentPatch(payload: Obj): Obj | null {
  const patch: Obj = {};
  for (const [section, value] of Object.entries(payload)) {
    if (!(section in CvContentSchema.shape) || value === undefined) continue;
    const schema = section === 'personalInfo'
      ? CvContentSchema.shape.personalInfo.partial()
      : CvContentSchema.shape[section as keyof typeof CvContentSchema.shape];
    const safe = checked(schema, value);
    if (safe === undefined) return null;
    patch[section] = safe;
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

/**
 * Carries the proposal over to the CV of now: what was typed since the question stays. A section
 * whose earlier state is not known is replaced, which is what the preview then shows.
 */
function onCurrentContent(patch: Obj, before: unknown, cv: CvDetail): Obj {
  // Through the same schema as the patch, so that a default it fills in is no change.
  const asked = isObject(before) ? contentPatch(before) : null;
  if (!asked) return patch;
  const current = cv.content as unknown as Obj;
  return Object.fromEntries(Object.entries(patch).map(([section, to]) => {
    let from = asked[section];
    if (from === undefined) return [section, to];
    if (isObject(from) && isObject(to)) {
      const known = from;
      from = Object.fromEntries(Object.keys(to).map((key) => [key, known[key]]));
    }
    return [section, mergeChange<unknown>(from, to, current[section] ?? []).value];
  }));
}

function designPatch(payload: Obj): { templateId?: string; designConfig?: Partial<DesignConfig> } | null {
  const templateId = RESUME_TEMPLATES.find((tpl) => tpl.id === payload.templateId)?.id;
  const config: Obj = {};
  for (const [key, value] of Object.entries(isObject(payload.designConfig) ? payload.designConfig : {})) {
    const schema = DesignConfigSchema.shape[key as keyof typeof DesignConfigSchema.shape];
    if (schema && value !== undefined && value !== null && schema.safeParse(value).success) config[key] = value;
  }
  const hasConfig = Object.keys(config).length > 0;
  if (!templateId && !hasConfig) return null;
  return { templateId, designConfig: hasConfig ? (config as Partial<DesignConfig>) : undefined };
}

export const changesCv = ({ kind }: AiProposedChange) => kind === 'patch_content' || kind === 'update_design';

/** The CV with the proposal applied, or null when the proposal cannot be used. */
export function cvAfterProposal(cv: CvDetail, proposal: ChatProposal): CvDetail | null {
  if (proposal.kind === 'patch_content') {
    const patch = contentPatch(proposal.payload);
    return patch && applyContentPatchToCv(cv, onCurrentContent(patch, proposal.before, cv));
  }
  if (proposal.kind === 'update_design') {
    const patch = designPatch(proposal.payload);
    return patch && applyDesignPatchToCv(cv, patch);
  }
  return null;
}

/** Only the parts that differ, so that a photo is not stored with every message. */
export function undoRecord(before: CvDetail, after: CvDetail): ProposalUndo {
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
  const [old, next] = [before.content, after.content] as unknown as [Obj, Obj];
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

/**
 * Puts back what the proposal changed and leaves everything else as it is now. Where the person
 * went on typing over the AI's own words, the original text wins and `overwritten` is true.
 */
export function undoProposal(cv: CvDetail, { before, after }: ProposalUndo): { cv: CvDetail; overwritten: boolean } {
  let overwritten = false;
  const back = <T>(from: T, to: T, current: T): T => {
    const merged = mergeChange(from, to, current);
    overwritten ||= merged.overwritten;
    return merged.value;
  };
  const next: CvDetail = { ...cv };
  if (after.templateId !== undefined && before.templateId !== undefined) {
    next.templateId = back(after.templateId, before.templateId, cv.templateId);
  }
  if (after.designConfig) {
    // Settings chosen since then need the base ones around them. With none left the result is an
    // empty object: a save skips undefined and would leave the AI's design in place.
    const isUntouched = isEqual(after.designConfig, cv.designConfig);
    const isBack = isEqual(before.designConfig ?? {}, cv.designConfig ?? {});
    const original = before.designConfig ?? (isUntouched || isBack ? undefined : DESIGN_BASE);
    next.designConfig = (back<object | undefined>(after.designConfig, original, cv.designConfig) ?? {}) as DesignConfig;
  }
  const [old, applied] = [(before.content ?? {}) as Obj, (after.content ?? {}) as Obj];
  const content = { ...(cv.content as unknown as Obj) };
  for (const section of keysOf(old, applied)) {
    // Personal details are recorded field by field; compared as a whole they never match.
    content[section] = back(applied[section], old[section], content[section]);
  }
  next.content = content as unknown as CvDetail['content'];
  return { cv: next, overwritten };
}

export interface NewLetter {
  title: string;
  templateId: string;
  content: CoverLetterContent;
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export function letterOf({ kind, payload }: AiProposedChange): NewLetter | null {
  if (kind !== 'create_cover_letter') return null;
  const content = CoverLetterContentSchema.safeParse(payload.content ?? {});
  if (!content.success) return null;
  return { title: text(payload.title), templateId: text(payload.templateId) || 'harvard-ats-clean', content: content.data };
}

export interface NewApplication {
  company: string;
  position: string;
  status: JobStatus;
  jobUrl: string;
  notes: string;
}

export function applicationOf({ kind, payload }: AiProposedChange): NewApplication | null {
  const company = text(payload.company);
  const position = text(payload.position);
  if (kind !== 'create_application' || !company || !position) return null;
  const status = JobStatusSchema.safeParse(payload.status);
  return { company, position, status: status.success ? status.data : 'saved', jobUrl: text(payload.jobUrl), notes: text(payload.notes) };
}

function creationOf(proposal: ChatProposal): ChangeGroup | null {
  const letter = letterOf(proposal);
  if (letter) {
    const { sender, recipient, ...rest } = letter.content;
    const words = (person: object) => Object.values(person).filter((v) => text(v) !== '');
    const rows: ChangeRow[] = changedRows({}, { sender: words(sender), recipient: words(recipient), ...rest });
    return { section: 'coverLetter', entry: letter.title || undefined, kind: 'added', rows };
  }
  const application = applicationOf(proposal);
  return application && { section: 'tracker', kind: 'added', rows: changedRows({}, { ...application }) };
}

/** What a proposal's card shows, for the CV as it is now. */
export function proposalView(proposal: ChatProposal, cv: CvDetail): ProposalView {
  const status = proposal.status ?? 'pending';
  if (!changesCv(proposal)) {
    const creation = creationOf(proposal);
    return { state: status === 'pending' && !creation ? 'invalid' : status, canUndo: false, changes: creation ? [creation] : [] };
  }
  const { undo } = proposal;
  if (status === 'applied' && undo) {
    const canUndo = !isEqual(partOf(undoProposal(cv, undo).cv), partOf(cv));
    if (canUndo) return { state: 'applied', canUndo, changes: changesBetween(undo.before, undo.after, cv) };
  } else if (status === 'applied') {
    return { state: 'applied', canUndo: false, changes: [] };
  }
  const next = cvAfterProposal(cv, proposal);
  const changes = next ? changesBetween(partOf(cv), partOf(next), cv) : [];
  if (status === 'rejected') return { state: 'rejected', canUndo: false, changes };
  return { state: !next ? 'invalid' : changes.length === 0 ? 'nothing' : 'pending', canUndo: false, changes };
}
