/**
 * @file export-document.ts
 * @description The CV as a list of headings and entries, for the exports that are text. It has what
 * the pages of the CV show, under the same headings, in the same order and language.
 */

import type { CvDetail, ResumeSectionOrderKey } from '@/contracts/cv.contract';
import { buildContactItems } from '../../../lib/pdf-engine/contact-items.ts';
import { getDocumentPdfLabels } from '../../../lib/pdf-engine/pdf-labels.ts';
import type { ResumePdfLabels } from '../../../lib/pdf-engine/pdf-theme.ts';
import { shownContent } from '../../../lib/pdf-engine/shown-cv.ts';
import { getTemplateSpec } from '../../../lib/pdf-engine/template-specs.ts';
import { resolveEffectiveSectionOrder } from '../../../lib/resume-presets.ts';

export interface ExportEntry {
  title: string;
  /** Where it was, or who gave it. */
  org?: string;
  /** Small facts next to it: a place, an address. */
  extras?: string[];
  dates?: string;
  paragraphs?: string[];
  bullets?: string[];
}

export type ExportSection = { heading: string } & (
  | { kind: 'text'; text: string }
  /** "Software: Excel, SAP" */
  | { kind: 'pairs'; pairs: { label: string; value: string }[] }
  /** `isShort`: one line each, as a certificate. */
  | { kind: 'entries'; entries: ExportEntry[]; isShort?: boolean }
);

const filled = (texts: (string | null | undefined)[]): string[] =>
  texts.flatMap((text) => (text?.trim() ? [text.trim()] : []));

/** `labels` from `cvPdfLabels`, as for the PDF. */
export function exportSections(cv: CvDetail, labels: ResumePdfLabels): ExportSection[] {
  const words = { ...getDocumentPdfLabels(labels.docLang ?? 'en'), ...labels };
  const content = shownContent(cv, getTemplateSpec(cv.templateId));
  const heading = (key: ResumeSectionOrderKey | 'objective') => words[key] ?? key;

  const period = ({ startDate, endDate, isCurrentRole }: { startDate?: string; endDate?: string | null; isCurrentRole?: boolean }) =>
    startDate || endDate || isCurrentRole ? filled([startDate, endDate || words.present]).join(' – ') : '';

  const entriesOf: Record<ResumeSectionOrderKey, () => ExportSection[]> = {
    summary: () =>
      (['summary', 'objective'] as const).flatMap((key) =>
        filled([content.personalInfo[key]]).map((text) => ({ kind: 'text' as const, heading: heading(key), text }))
      ),
    experience: () => entries('experience', content.experience.map((job) => ({
      title: job.position,
      org: job.company,
      extras: filled([job.location]),
      dates: period(job),
      bullets: job.highlights,
    }))),
    education: () => entries('education', content.education.map((school) => ({
      title: school.institution,
      org: filled([school.degree, school.field]).join(', '),
      extras: school.gpa ? [`GPA: ${school.gpa}`] : [],
      dates: period(school),
      bullets: school.highlights,
    }))),
    projects: () => entries('projects', content.projects.map((project) => ({
      title: project.name,
      extras: filled([project.url]),
      paragraphs: filled([
        project.technologies?.length ? `${words.technologies} ${project.technologies.join(', ')}` : '',
        project.description,
      ]),
      bullets: project.highlights,
    }))),
    skills: () => pairs('skills', content.skills.map(({ name, keywords }) => ({ label: name, value: keywords.join(', ') }))),
    languages: () => pairs('languages', content.languages.map(({ language, fluency, certification }) => {
      const level = words.fluency?.[fluency] ?? fluency;
      return { label: language, value: certification?.trim() ? `${level} (${certification.trim()})` : level };
    })),
    certifications: () => entries('certifications', content.certifications.map((entry) => ({
      title: entry.title,
      org: entry.issuer,
      dates: entry.date,
      paragraphs: filled([entry.description]),
    })), true),
    awards: () => entries('awards', content.awards.map((entry) => ({
      title: entry.title,
      org: entry.awarder,
      extras: filled([entry.url]),
      dates: entry.date,
      paragraphs: filled([entry.description]),
    })), true),
    volunteer: () => entries('volunteer', content.volunteer.map((entry) => ({
      title: entry.position,
      org: entry.organization,
      extras: filled([entry.location]),
      dates: period(entry),
      bullets: entry.highlights,
    }))),
    interests: () => pairs('interests', content.interests.map(({ name, keywords }) => ({ label: name, value: keywords.join(', ') }))),
    references: () => entries('references', content.references.map((entry) => ({
      title: entry.name,
      org: filled([entry.position, entry.company]).join(', '),
      paragraphs: filled([entry.description, filled([entry.phone, entry.email]).join(' · ')]),
    })), true),
  };

  function entries(key: ResumeSectionOrderKey, list: ExportEntry[], isShort = false): ExportSection[] {
    return list.length > 0 ? [{ kind: 'entries', heading: heading(key), entries: list, isShort }] : [];
  }
  function pairs(key: ResumeSectionOrderKey, list: { label: string; value: string }[]): ExportSection[] {
    return list.length > 0 ? [{ kind: 'pairs', heading: heading(key), pairs: list }] : [];
  }

  return resolveEffectiveSectionOrder(cv.designConfig).flatMap((key) => entriesOf[key]());
}

/** E-mail, phone and the rest of the header, in the words of the CV's language. */
export const exportContacts = (cv: CvDetail, labels: ResumePdfLabels): string[] =>
  buildContactItems(cv.content, { ...getDocumentPdfLabels(labels.docLang ?? 'en'), ...labels }).map(({ value }) => value);

/** "Accountant — Lotus | Hanoi (2020 – 2024)" */
export function entryLine({ title, org, extras = [], dates }: ExportEntry, asTitle = (text: string) => text): string {
  const [first, ...rest] = filled([title, org]);
  const name = [first ? asTitle(first) : '', ...rest].filter(Boolean).join(' — ');
  const line = [name, ...extras].filter(Boolean).join(' | ');
  return dates?.trim() ? `${line} (${dates.trim()})`.trim() : line;
}
