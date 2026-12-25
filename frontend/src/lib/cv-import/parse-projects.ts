/**
 * @file parse-projects.ts
 * @description The projects of a CV. A project has no field for its dates: they open its description.
 */

import type { ProjectEntry } from '../../contracts/cv.contract.ts';
import { isDateLine, readDates } from './date-range.ts';
import { groupEntries, type BodyLine, type EntryReader } from './group-entries.ts';
import { OWN_LABELS } from './section-headings.ts';
import { BULLET_PREFIX_RE, plainText, splitColumns, URL_SEARCH_RE } from './text-lines.ts';

const OWN_TECH_LABELS = [...new Set(OWN_LABELS.map(({ technologies }) => technologies.replace(/[:：]$/, '')))]
  .map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('|');
const TECH_LABEL_RE = new RegExp(
  `^(?:${OWN_TECH_LABELS}|Tech Stack|Technologies|Tech|Stack|Tools|Công nghệ|Công cụ[^:：]*)\\s*[:：]\\s*(.+)$`,
  'i'
);

const splitList = (text: string) => text.split(/[,;|•]/).map((item) => item.trim()).filter(Boolean);

function toProject(heading: string, body: readonly BodyLine[]): ProjectEntry {
  const url = heading.match(URL_SEARCH_RE)?.[0].replace(/[.,;)]+$/, '');
  let name = url ? heading.replace(url, '').replace(/[()|\-–—\s]+$/, '').trim() : heading;

  const technologies: string[] = [];
  const inBrackets = /\(([^)]{2,80})\)$/.exec(name);
  if (inBrackets?.[1].includes(',')) {
    technologies.push(...splitList(inBrackets[1]));
    name = name.slice(0, inBrackets.index).trim();
  }

  const description: string[] = [];
  for (const { text } of body.filter(({ isBullet }) => !isBullet)) {
    const tech = TECH_LABEL_RE.exec(text);
    if (tech) technologies.push(...splitList(tech[1]));
    else description.push(text);
  }
  return {
    id: crypto.randomUUID(),
    name,
    description: description.join(' '),
    ...(url ? { url } : {}),
    technologies: [...new Set(technologies)],
    highlights: body.filter(({ isBullet }) => isBullet).map(({ text }) => text),
    hidden: false,
  };
}

/** Without dates on lines of their own, a heading, a period or an address starts the next project. */
function readByHeadings(lines: readonly string[]): ProjectEntry[] {
  const projects: { heading: string; body: BodyLine[] }[] = [];
  const isPeriodLine = (line: string) => {
    const dates = BULLET_PREFIX_RE.test(line) ? null : readDates(line);
    return Boolean(dates?.isRange && dates.isApart);
  };

  for (const line of lines.map((item) => item.trim()).filter(Boolean)) {
    const project = projects.at(-1);
    const last = project?.body.at(-1);
    const text = plainText(line);
    const isBullet = BULLET_PREFIX_RE.test(line);
    const isHeadingLike = splitColumns(text).length >= 2 || /^\p{Lu}[^.:!?]{2,55}$/u.test(text);
    if (
      !project || /^###\s+/.test(line) || isPeriodLine(line) ||
      (last?.isBullet && line.match(URL_SEARCH_RE) !== null) ||
      (last?.isBullet && !isBullet && /[.!?]$/.test(last.text) && isHeadingLike)
    ) {
      projects.push({ heading: text, body: [] });
    } else if (last?.isBullet && !isBullet) {
      last.text = `${last.text} ${text}`;
    } else {
      project.body.push({ text, isBullet });
    }
  }
  return projects.map(({ heading, body }) => toProject(heading, body));
}

const READER: EntryReader = {
  slots: 1,
  kindOf: () => null,
  countNames: (lines) => lines.length,
  isPlace: () => false,
  startsWithOneDate: () => false,
};

export function parseProjectsSection(lines: string[]): ProjectEntry[] {
  if (!lines.some((line) => isDateLine(plainText(line)))) return readByHeadings(lines);
  return groupEntries(lines, READER).map(({ head, dates, datedText, body }) => {
    const [name = '', ...others] = head;
    const isBeside = dates !== null && dates.withoutDate === name;
    const notes = [...(dates && !isBeside ? [dates.raw] : []), ...others].map((text) => ({ text, isBullet: false }));
    return toProject(isBeside ? datedText : name, [...notes, ...body]);
  });
}
