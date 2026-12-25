/**
 * @file section-headings.ts
 * @description Tells which lines of a CV are headings, and of which section. A line is a heading when
 * it says nothing but the name of a section. Other lines are one only where their form leaves no doubt.
 */

import { allCvPdfLabels } from '../cv-pdf-labels.ts';
import { isDateLine, readDates } from './date-range.ts';
import { isPlace, jobKind, schoolKind } from './line-kind.ts';
import { DOCUMENT_TITLES, SECTION_ALIASES, type SectionKind } from './section-aliases.ts';
import { BULLET_PREFIX_RE, plainText } from './text-lines.ts';

/** What a line is: the start of a section, of one that has no place in EzCV, a title of the page, or text. */
export type LineRole = SectionKind | 'unknown' | 'title' | null;

export const OWN_LABELS = allCvPdfLabels();

const KINDS = Object.keys(SECTION_ALIASES) as SectionKind[];

/** Without the number, the colon and the ornaments around it, and with one word for "and". */
function headingKey(line: string): string {
  return line
    .normalize('NFKC')
    .trim()
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/^(?:\d{1,2}|[IVX]{1,4}|[A-H])\s*[.)/]\s*/, '')
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/[^\p{L}\p{N}.,;!?)]+$/u, '')
    .toLowerCase()
    .replace(/\s+(?:and|và|及|与|與)\s+|\s*[&＆]\s*/gu, ' & ')
    .replace(/\s+/g, ' ')
    .trim();
}

const CJK_RE = /[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/;

/** Vietnamese without its marks, and any language without spaces between its letters. */
const foldKey = (key: string): string =>
  CJK_RE.test(key)
    ? key.replace(/[\s・]+/g, '')
    : key.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/\s*[/&]\s*/g, ' & ');

const LOOKUP = new Map<string, SectionKind>();
const FOLDED = new Map<string, SectionKind>();
for (const kind of KINDS) {
  const own = OWN_LABELS.map((labels) => (labels as Partial<Record<SectionKind, string>>)[kind] ?? '');
  for (const key of [...SECTION_ALIASES[kind], ...own].map(headingKey).filter(Boolean)) {
    LOOKUP.set(key, kind);
    FOLDED.set(foldKey(key), kind);
  }
}
const SPACED = new Map([...FOLDED].map(([key, kind]) => [key.replace(/\s+/g, ''), kind]));

/** The section that the line names, and nothing besides. */
export function detectHeading(line: string): SectionKind | null {
  const text = line.trim();
  if (!text || text.length > 68) return null;
  const key = headingKey(text);
  const kind = LOOKUP.get(key) ?? FOLDED.get(foldKey(key));
  if (kind) return kind;
  // "K I N H  N G H I Ệ M": some designs put a space between all letters.
  const letters = key.split(' ');
  const isSpaced = letters.length >= 4 && letters.every((letter) => Array.from(letter).length === 1);
  return isSpaced ? (SPACED.get(foldKey(letters.join(''))) ?? null) : null;
}

const isDocumentTitle = (line: string) => DOCUMENT_TITLES.has(headingKey(line));

/** The section whose name is a part of the line: "Kinh nghiệm giảng dạy". The longest name counts. */
function kindInside(line: string): SectionKind | null {
  const text = ` ${headingKey(line)} `;
  let best: [string, SectionKind] | null = null;
  for (const [key, kind] of LOOKUP) {
    const isInside = CJK_RE.test(key) ? key.length >= 2 && text.includes(key) : key.length >= 4 && text.includes(` ${key} `);
    if (isInside && key.length > (best?.[0].length ?? 0)) best = [key, kind];
  }
  return best?.[1] ?? null;
}

interface Look {
  /** The level of a Markdown heading, 0 for none. */
  level: number;
  /** The sign or number in front. */
  mark: string;
  isCapitals: boolean;
  hasColon: boolean;
}

function lookOf(line: string): Look {
  const text = line.trim();
  const mark = /^(?:(\d{1,2}\s*[.)/](?=\s)|[IVX]{1,4}\s*[.)/](?=\s))|([^\p{L}\p{N}\s#*(]))/u.exec(text);
  return {
    level: /^#+(?=\s)/.exec(text)?.[0].length ?? 0,
    mark: mark ? (mark[1] ? '1' : mark[2]) : '',
    isCapitals: (text.match(/\p{Lu}/gu)?.length ?? 0) >= 2 && !/\p{Ll}/u.test(text),
    hasColon: /[:：]$/.test(text),
  };
}

/** Whether `look` stands out less than the heading above it. */
function isLesser(look: Look, above: Look): boolean {
  if (above.level > 0) return look.level === 0 || look.level > above.level;
  return (above.isCapitals && !look.isCapitals) || (!above.hasColon && look.hasColon) || (above.mark !== '' && look.mark === '') || (above.mark === '' && /[-•*+]/.test(look.mark));
}

const ENTRY_SECTIONS = new Set<LineRole>(['experience', 'education', 'projects', 'volunteer']);
/** What people also write inside a job: "Thành tích:", "Dự án:", "Technologies". */
const INSIDE_JOBS = new Set<LineRole>(['awards', 'projects', 'skills', 'certifications', 'summary', 'objective']);
const JOB_SECTIONS = new Set<LineRole>(['experience', 'volunteer', 'projects']);

class HeadingFinder {
  private readonly lines: readonly string[];
  private readonly roles: LineRole[];

  constructor(lines: readonly string[]) {
    this.lines = lines;
    this.roles = lines.map(detectHeading);
  }

  find(): LineRole[] {
    this.dropThoseInsideJobs();
    this.addUnknown();
    this.lines.forEach((line, index) => {
      if (this.roles[index] === null && this.sectionAt(index) === null && isDocumentTitle(line)) this.roles[index] = 'title';
    });
    return this.roles;
  }

  /** Index of the heading over a line, -1 at the top of the CV. */
  private headingOver(index: number): number {
    return this.roles.findLastIndex((role, at) => at < index && role !== null && role !== 'title');
  }

  private sectionAt(index: number): LineRole {
    return this.roles[this.headingOver(index)] ?? null;
  }

  private dropThoseInsideJobs(): void {
    const seen = new Map<string, number>();
    this.lines.forEach((line, index) => {
      if (this.roles[index] !== null) seen.set(headingKey(line), (seen.get(headingKey(line)) ?? 0) + 1);
    });
    this.lines.forEach((line, index) => {
      if (!INSIDE_JOBS.has(this.roles[index]) || !JOB_SECTIONS.has(this.sectionAt(index))) return;
      const over = this.headingOver(index);
      const isRepeated = (seen.get(headingKey(line)) ?? 0) > 1;
      if (!isRepeated && !isLesser(lookOf(line), lookOf(this.lines[over]))) return;
      // "Kỹ năng" is most often a section, however it looks, unless another job follows it.
      if (this.roles[index] === 'skills' && !isRepeated && !this.hasJobAfter(index)) return;
      this.roles[index] = null;
    });
  }

  private hasJobAfter(index: number): boolean {
    for (let at = index + 1; at < this.lines.length && this.roles[at] === null; at++) {
      const line = this.lines[at].trim();
      if (!BULLET_PREFIX_RE.test(line) && readDates(plainText(line))?.isRange) return true;
    }
    return false;
  }

  /** Lines in the form of the known headings, with words that nobody has listed. */
  private addUnknown(): void {
    const known = this.lines.flatMap((line, index) => (this.roles[index] === null ? [] : [lookOf(line)]));
    if (known.length === 0) return;
    const levels = known.map(({ level }) => level).filter((level) => level > 0);
    const level = levels.length > 0 ? Math.min(...levels) : 0;
    const isMarked = known.length >= 2 && known[0].mark !== '' && !/[-•*+]/.test(known[0].mark) && known.every(({ mark }) => mark === known[0].mark);
    const areCapitals = known.length >= 2 && known.every(({ isCapitals }) => isCapitals);

    this.lines.forEach((line, index) => {
      const text = plainText(line);
      if (this.roles[index] !== null || !text || this.isFirst(index)) return;
      const look = lookOf(line);
      const isTop = this.headingOver(index) < 0;
      const isShort = text.length <= 60 && text.split(/\s+/).length <= 8 && !/[.;!?。]$/.test(text);
      const isCertain =
        level > 0
          ? look.level > 0 && look.level <= level
          : isShort && (isMarked ? look.mark === known[0].mark && look.isCapitals === known[0].isCapitals : areCapitals && look.isCapitals && this.isLoneTitle(index));
      if (!isCertain) return;

      const inside = kindInside(line);
      if (inside === null) {
        if (!isTop) this.roles[index] = 'unknown';
      } else if (inside !== this.sectionAt(index) || ENTRY_SECTIONS.has(inside)) {
        this.roles[index] = inside;
      }
    });
  }

  private isFirst(index: number): boolean {
    return this.lines.slice(0, index).every((line) => !line.trim());
  }

  /** Capitals alone may also be a company, a title or a name: here they are none of these. */
  private isLoneTitle(index: number): boolean {
    const text = plainText(this.lines[index]);
    if (/[\p{N},;@|/]|\s{2,}/u.test(text) || (text.match(/\p{Lu}/gu)?.length ?? 0) < 4 || !/\s/.test(text)) return false;
    if (jobKind(text) !== null || schoolKind(text) !== null || isPlace(text)) return false;
    if (kindInside(text) !== null) return true;

    const over = this.headingOver(index);
    const end = this.roles.findIndex((role, at) => at > index && role !== null);
    const section = this.lines.slice(over + 1, end < 0 ? undefined : end).filter((line) => line.trim());
    const isAlone = section.filter((line) => lookOf(line).isCapitals).length === 1;
    const at = section.indexOf(this.lines[index]);
    if (!isAlone || at === 0) return false;
    if (!ENTRY_SECTIONS.has(this.sectionAt(index))) return true;
    // Dates close by make it a name of an entry.
    return !isDateLine(plainText(section[at - 1])) && !section.slice(at + 1, at + 4).some((line) => readDates(plainText(line))?.isRange);
  }
}

/** The role of every line, `null` for text. */
export const findHeadings = (lines: readonly string[]): LineRole[] => new HeadingFinder(lines).find();
