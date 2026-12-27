/**
 * @file export-document.ts
 * @description The CV as a list of headings and entries, for the exports that are text. It has what
 * the pages of the CV show, under the same headings, in the same order and language.
 */

import type { CvDetail, ResumeSectionOrderKey } from '@/contracts/cv.contract';
import { periodText, printedDate } from '../../../lib/cv-entries.ts';
import { mailHref, shownAddress, telHref, webHref } from '../../../lib/link-targets.ts';
import { buildContactItems, type ContactItem } from '../../../lib/pdf-engine/contact-items.ts';
import { getDocumentPdfLabels } from '../../../lib/pdf-engine/pdf-labels.ts';
import type { ResumePdfLabels } from '../../../lib/pdf-engine/pdf-theme.ts';
import { shownContent } from '../../../lib/pdf-engine/shown-cv.ts';
import { getTemplateSpec } from '../../../lib/pdf-engine/template-specs.ts';
import { resolveEffectiveSectionOrder } from '../../../lib/resume-presets.ts';

/** A text, and where it goes when it is pressed. */
export interface ExportLink {
  text: string;
  href?: string;
}

export interface ExportEntry {
  title: string;
  /** The title is a link; the address itself is not printed. */
  titleHref?: string;
  /** Where it was, or who gave it. */
  org?: string;
  /** Small facts next to it: a place, a grade. */
  extras?: string[];
  /** Its own addresses as they were typed, so that the import finds them again; printed after them. */
  addresses?: ExportLink[];
  dates?: string;
  paragraphs?: string[];
  /** The last paragraph: how to reach a person. */
  contacts?: ExportLink[];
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

/** The same address twice is printed once, as on the pages. */
const addressesOf = (...urls: (string | undefined)[]): ExportLink[] =>
  filled(urls)
    .filter((text, index, all) => all.findIndex((other) => shownAddress(other) === shownAddress(text)) === index)
    .map((text) => ({ text, href: webHref(text) }));

/** `labels` from `cvPdfLabels`, as for the PDF. */
export function exportSections(cv: CvDetail, labels: ResumePdfLabels): ExportSection[] {
  const words = { ...getDocumentPdfLabels(labels.docLang ?? 'en'), ...labels };
  const content = shownContent(cv, getTemplateSpec(cv.templateId));
  const heading = (key: ResumeSectionOrderKey | 'objective') => words[key] ?? key;

  const entriesOf: Record<ResumeSectionOrderKey, () => ExportSection[]> = {
    summary: () =>
      (['summary', 'objective'] as const).flatMap((key) =>
        filled([content.personalInfo[key]]).map((text) => ({ kind: 'text' as const, heading: heading(key), text }))
      ),
    experience: () => entries('experience', content.experience.map((job) => ({
      title: job.position,
      org: job.company,
      extras: filled([job.location]),
      dates: periodText(job, words.present, words.docLang),
      bullets: job.highlights,
    }))),
    education: () => entries('education', content.education.map((school) => ({
      title: school.institution,
      org: filled([school.degree, school.field]).join(', '),
      extras: school.gpa ? [`GPA: ${school.gpa}`] : [],
      dates: periodText(school, words.present, words.docLang),
      bullets: school.highlights,
    }))),
    projects: () => entries('projects', content.projects.map((project) => ({
      title: project.name,
      addresses: addressesOf(project.url, project.sourceUrl),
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
      titleHref: webHref(entry.url),
      org: entry.issuer,
      dates: printedDate(entry.date, words.docLang),
      paragraphs: filled([entry.description]),
    })), true),
    awards: () => entries('awards', content.awards.map((entry) => ({
      title: entry.title,
      org: entry.awarder,
      addresses: addressesOf(entry.url),
      dates: printedDate(entry.date, words.docLang),
      paragraphs: filled([entry.description]),
    })), true),
    volunteer: () => entries('volunteer', content.volunteer.map((entry) => ({
      title: entry.position,
      org: entry.organization,
      extras: filled([entry.location]),
      dates: periodText(entry, words.present, words.docLang),
      bullets: entry.highlights,
    }))),
    interests: () => pairs('interests', content.interests.map(({ name, keywords }) => ({ label: name, value: keywords.join(', ') }))),
    references: () => entries('references', content.references.map((entry) => ({
      title: entry.name,
      org: filled([entry.position, entry.company]).join(', '),
      paragraphs: filled([entry.description]),
      contacts: [
        ...filled([entry.phone]).map((text) => ({ text, href: telHref(text) })),
        ...filled([entry.email]).map((text) => ({ text, href: mailHref(text) })),
      ],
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
export const exportContacts = (cv: CvDetail, labels: ResumePdfLabels): ContactItem[] =>
  buildContactItems(cv.content, { ...getDocumentPdfLabels(labels.docLang ?? 'en'), ...labels });

/** "Accountant — Lotus | Hanoi (2020 – 2024)" */
export function entryLine({ title, org, extras = [], addresses = [], dates }: ExportEntry, asTitle = (text: string) => text): string {
  const [first, ...rest] = filled([title, org]);
  const name = [first ? asTitle(first) : '', ...rest].filter(Boolean).join(' — ');
  const line = [name, ...extras, ...addresses.map(({ text }) => text)].filter(Boolean).join(' | ');
  return dates?.trim() ? `${line} (${dates.trim()})`.trim() : line;
}
