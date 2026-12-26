/**
 * @file editor-selection.ts
 * @description Shared "what is open in the editor" model (header / section / entry), used by the
 * drill-down editor panel and (later) the preview overlay to highlight the same block.
 */

import type { CvContent } from '@/contracts/cv.contract';

/** Sections that hold a list of entries and can be drilled into. */
export type ListSectionId =
  | 'profiles'
  | 'experience'
  | 'education'
  | 'skills'
  | 'projects'
  | 'languages'
  | 'awards'
  | 'certifications'
  | 'interests'
  | 'volunteer'
  | 'references';

export type EditorSelection =
  | { kind: 'header' }
  | { kind: 'section'; sectionId: ListSectionId }
  | { kind: 'item'; sectionId: ListSectionId; itemId: string };

/** What the editor shows: the list of sections, or one of them. The profiles are among the basics. */
export type EditorView = 'overview' | 'basics' | Exclude<ListSectionId, 'profiles'>;

export function editorView(selection: EditorSelection | null): EditorView {
  if (!selection) return 'overview';
  if (selection.kind === 'header' || selection.sectionId === 'profiles') return 'basics';
  return selection.sectionId;
}

export function isSameSelection(a: EditorSelection | null, b: EditorSelection | null): boolean {
  if (!a || !b) return a === b;
  if (a.kind !== b.kind) return false;
  if (a.kind === 'header') return true;
  if (a.kind === 'section' && b.kind === 'section') return a.sectionId === b.sectionId;
  if (a.kind === 'item' && b.kind === 'item') {
    return a.sectionId === b.sectionId && a.itemId === b.itemId;
  }
  return false;
}

export interface EntrySummary {
  id: string;
  title: string;
  subtitle: string;
  hidden: boolean;
}

/** Stable id for an entry; skill groups may lack an id, so fall back to their index. */
export function skillEntryId(group: { id?: string }, index: number): string {
  return group.id ?? `skill-${index}`;
}

const join = (...parts: Array<string | undefined | null>) =>
  parts.filter((p) => p && p.trim()).join(' · ');

/** Lists the entries of a section as `{ id, title, subtitle }` rows for the drill-down list. */
export function getEntrySummaries(content: CvContent, sectionId: ListSectionId): EntrySummary[] {
  switch (sectionId) {
    case 'profiles':
      return (content.profiles ?? []).map((p) => ({
        id: p.id,
        title: p.network,
        subtitle: p.username || p.url,
        hidden: Boolean(p.hidden),
      }));
    case 'experience':
      return content.experience.map((e) => ({
        id: e.id,
        title: e.position,
        subtitle: join(e.company, e.startDate),
        hidden: Boolean(e.hidden),
      }));
    case 'education':
      return content.education.map((e) => ({
        id: e.id,
        title: e.institution,
        subtitle: join(e.degree, e.field),
        hidden: Boolean(e.hidden),
      }));
    case 'skills':
      return content.skills.map((s, i) => ({
        id: skillEntryId(s, i),
        title: s.name,
        subtitle: (s.keywords ?? []).slice(0, 4).join(', '),
        hidden: Boolean(s.hidden),
      }));
    case 'projects':
      return content.projects.map((p) => ({
        id: p.id,
        title: p.name,
        subtitle: p.url ?? '',
        hidden: Boolean(p.hidden),
      }));
    case 'languages':
      return (content.languages ?? []).map((l) => ({
        id: l.id,
        title: l.language,
        subtitle: String(l.fluency ?? ''),
        hidden: Boolean(l.hidden),
      }));
    case 'awards':
      return (content.awards ?? []).map((a) => ({
        id: a.id,
        title: a.title,
        subtitle: a.awarder,
        hidden: Boolean(a.hidden),
      }));
    case 'certifications':
      return (content.certifications ?? []).map((c) => ({
        id: c.id,
        title: c.title,
        subtitle: c.issuer,
        hidden: Boolean(c.hidden),
      }));
    case 'interests':
      return (content.interests ?? []).map((i) => ({
        id: i.id,
        title: i.name,
        subtitle: (i.keywords ?? []).slice(0, 4).join(', '),
        hidden: Boolean(i.hidden),
      }));
    case 'volunteer':
      return (content.volunteer ?? []).map((v) => ({
        id: v.id,
        title: v.position,
        subtitle: v.organization,
        hidden: Boolean(v.hidden),
      }));
    case 'references':
      return (content.references ?? []).map((r) => ({
        id: r.id,
        title: r.name,
        subtitle: join(r.position, r.company),
        hidden: Boolean(r.hidden),
      }));
  }
}
