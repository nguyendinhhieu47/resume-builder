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
import { changedRows, describeChanges, entryName, isBlank, type ChangeGroup, type ChangeRow, type CvPart } from './cv-changes.ts';
import { isEqual, isObject, type Obj } from './deep-equal.ts';
import { isEditOf } from './match-items.ts';
import { mergeChange } from './merge-change.ts';
import { notBack, undoAll, undoProposal, type ProposalUndo } from './proposal-undo.ts';
import { RESUME_TEMPLATES } from './templates.ts';

export { undoProposal, undoRecord } from './proposal-undo.ts';

export interface ChatProposal extends AiProposedChange {
  /** The built-in rules left blanks in it for the person to fill in; see model-text.ts. */
  hasBlanks?: boolean;
  /** The built-in rules wrote something in it from a model: it may not be true for the person. */
  isModelText?: boolean;
  /** One record for every time it was applied, the last one at the end. */
  undos?: ProposalUndo[];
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
  /** What the CV said before the proposal, does not say now, and undo cannot bring back. */
  originals: ChangeGroup[];
  /** What the AI added and the person changed: undo leaves it in the CV. */
  reworked: ChangeGroup[];
  /** Later proposals lie on top of it; once they are undone, this one can be undone again. */
  isCovered: boolean;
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
  const asked = isObject(before) ? before : {};
  const current = cv.content as unknown as Obj;
  return Object.fromEntries(Object.entries(patch).map(([section, to]) => {
    // Each section by itself: the server sends null for one that the CV does not have.
    let from = contentPatch({ [section]: asked[section] })?.[section];
    if (from === undefined) return [section, to];
    if (isObject(from) && isObject(to)) {
      const known = from;
      from = Object.fromEntries(Object.keys(to).map((key) => [key, known[key]]));
    }
    return [section, mergeChange<unknown>(from, to, current[section] ?? [], 'apply')];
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

/** What a change that is taken back, or cannot be, has left behind; each at its own place in the CV. */
export function leftBy({ before, after }: ProposalUndo, cv: CvDetail): Pick<ProposalView, 'originals' | 'reworked'> {
  const [originals, reworked]: ChangeGroup[][] = [[], []];
  const drawn = (part: CvPart) => (before.designConfig || after.designConfig ? asDrawn(part, cv.templateId) : part);
  const add = (groups: ChangeGroup[], [section, ...place]: unknown[], rowsOf: (field?: string) => ChangeRow[]) => {
    const entry = isObject(place[0]) ? entryName(place.shift()) : undefined;
    const rows = rowsOf(place[0] as string | undefined);
    const last = groups.at(-1);
    if (last?.section === section && last?.entry === entry) last?.rows.push(...rows);
    else groups.push({ section: section as string, entry, kind: 'changed', rows });
  };
  for (const { path, from, to, current } of notBack(drawn(partOf(cv)), { before: drawn(before), after: drawn(after), order: 0 })) {
    if (!isBlank(to)) {
      add(originals, path, (field) => (field ? [{ field, before: to }] : changedRows(to as Obj, (from ?? {}) as Obj))
        .flatMap(({ field: name, before: old }) => (isBlank(old) ? [] : [{ field: name, kind: 'original', before: old }])));
    } else if (isObject(current) || isEditOf(from, current)) {
      add(reworked, path, (field) => (field ? [{ field, kind: 'added', after: current }] : []));
    }
  }
  return { originals: originals.filter(({ rows }) => rows.length > 0), reworked };
}

/** The rows of `groups` that `others` has too. */
const inBoth = (groups: ChangeGroup[], others: ChangeGroup[]): ChangeGroup[] => groups.flatMap((group) => {
  const same = others.filter(({ section, entry }) => section === group.section && entry === group.entry);
  const rows = group.rows.filter((row) => same.some((other) => other.rows.some((r) => isEqual(r, row))));
  return rows.length > 0 || (group.rows.length === 0 && same.length > 0) ? [{ ...group, rows }] : [];
});

/** What a proposal's card shows, for the CV as it is now. `history`: the records of the whole chat. */
export function proposalView(proposal: ChatProposal, cv: CvDetail, history: readonly ProposalUndo[] = []): ProposalView {
  const status = proposal.status ?? 'pending';
  const view: ProposalView = { state: status, canUndo: false, changes: [], originals: [], reworked: [], isCovered: false };
  if (!changesCv(proposal)) {
    const creation = creationOf(proposal);
    return { ...view, state: status === 'pending' && !creation ? 'invalid' : status, changes: creation ? [creation] : [] };
  }
  const { undos } = proposal;
  const live = (undos ?? []).filter(({ isUndone }) => !isUndone);
  const laterThan = ({ order }: ProposalUndo) => history.filter((r) => !r.isUndone && r.order > order && !undos?.includes(r));
  // Applied before undo records existed.
  if (status === 'applied' && !undos) return view;
  // Whether it counts as applied is asked anew each time: a later proposal that hides it can go.
  const back = undoAll(cv, live);
  const applied = !isEqual(partOf(back), partOf(cv));
  const left = (undos ?? []).filter(({ isUndone }) => isUndone || !applied).map((record) => {
    const now = leftBy(record, back);
    const later = now.reworked.length > 0 ? laterThan(record) : [];
    // What only a later proposal changed was not changed by the person.
    return later.length === 0 ? now : { ...now, reworked: inBoth(now.reworked, leftBy(record, undoAll(cv, [...live, ...later])).reworked) };
  });
  const originals = left.flatMap((l) => l.originals);
  if (applied) {
    const { before, after } = undos?.findLast((record) => !record.isUndone && !isEqual(undoProposal(partOf(cv), record), partOf(cv))) ?? {};
    return { ...view, state: 'applied', canUndo: true, changes: changesBetween(before ?? {}, after ?? {}, cv), originals };
  }
  const next = cvAfterProposal(cv, proposal);
  const changes = next ? changesBetween(partOf(cv), partOf(next), cv) : [];
  if (status === 'rejected') return { ...view, changes };
  const state = !next ? 'invalid' : changes.length === 0 ? 'nothing' : 'pending';
  const isCovered = live.some((record) => {
    const below = undoAll(cv, laterThan(record));
    return !isEqual(partOf(undoProposal(below, record)), partOf(below));
  });
  return { ...view, state, changes, originals, reworked: left.flatMap((l) => l.reworked), isCovered };
}
