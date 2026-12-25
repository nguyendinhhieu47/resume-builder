/**
 * @file cv-entries.ts
 * @description Which entries of a CV count. A new entry is empty until something is typed in it:
 * the pages, the exports, the score and the AI all leave it out, by the same rules.
 */

import type { CvContent } from '@/contracts/cv.contract';

const said = (text: unknown): text is string => typeof text === 'string' && text.trim() !== '';

/** The texts that say something, as they were typed. */
export const saidOf = (texts: readonly (string | null | undefined)[] | null | undefined): string[] =>
  (texts ?? []).filter(said);

/** Chosen from a list or set by EzCV: they say nothing by themselves. */
const NOT_TYPED = new Set(['id', 'category', 'proficiency', 'fluency', 'network', 'icon']);

/** Whether anything has been typed in an entry. */
export function hasContent(entry: object): boolean {
  return Object.entries(entry).some(
    ([key, value]) => !NOT_TYPED.has(key) && (Array.isArray(value) ? value.some(said) : said(value))
  );
}

/** Old and imported data may not have the list at all. */
const shown = <T extends { hidden?: boolean }>(entries: T[] | null | undefined, isEnough: (entry: T) => boolean): T[] =>
  (entries ?? []).filter((entry) => entry && !entry.hidden && isEnough(entry));

/** The entries that are on the pages: not hidden, and with enough in them to print. */
export function shownEntries(content: CvContent) {
  return {
    experience: shown(content.experience, hasContent),
    education: shown(content.education, hasContent),
    projects: shown(content.projects, hasContent),
    skills: shown(content.skills, (skill) => said(skill.name) || saidOf(skill.keywords).length > 0),
    languages: shown(content.languages, (entry) => said(entry.language)),
    // The address of a certificate is not printed.
    certifications: shown(content.certifications, (entry) => hasContent({ ...entry, url: '' })),
    awards: shown(content.awards, (entry) => said(entry.title)),
    volunteer: shown(content.volunteer, (entry) => said(entry.position) || said(entry.organization)),
    interests: shown(content.interests, (entry) => said(entry.name) || saidOf(entry.keywords).length > 0),
    references: shown(content.references, (entry) => said(entry.name) || said(entry.company)),
  };
}

interface Period {
  startDate?: string | null;
  endDate?: string | null;
  isCurrentRole?: boolean;
}

/** "2020 – 2022". What has a start and no end is still going on; without any date there is nothing to print. */
export function periodText({ startDate, endDate, isCurrentRole }: Period, present: string): string {
  const start = startDate?.trim();
  const end = isCurrentRole ? present : endDate?.trim() || (start ? present : '');
  return [start, end].filter(Boolean).join(' – ');
}
