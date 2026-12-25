/**
 * @file group-entries.ts
 * @description Finds the entries of a section by structure. Each period is the anchor of one entry;
 * the names stand before it, after it or on both sides, and the first entry of the section shows
 * which. A line that fits no name stays in the entry it is in: nothing here makes an entry of it.
 */

import { isDateLine, isDuration, readDates, type DatedLine } from './date-range.ts';
import { joinJapaneseRows } from './japanese-rows.ts';
import { isSentence } from './line-kind.ts';
import { BULLET_PREFIX_RE, joinWrapped, lineWidth, plainText, splitColumns } from './text-lines.ts';

export interface BodyLine {
  text: string;
  isBullet: boolean;
}

export interface EntryGroup {
  /** The lines with the names, as they stand, without the dates. */
  head: string[];
  /** How many of `head` stand before the dates or beside them. */
  leading: number;
  dates: DatedLine | null;
  /** The line the dates were read from, whole. */
  datedText: string;
  body: BodyLine[];
}

export interface EntryReader {
  /** How many names an entry has: two for a job, its position and company. */
  slots: number;
  /** What the words of a line say it is. */
  kindOf: (text: string) => string | null;
  /** How many of the names these lines hold. */
  countNames: (lines: readonly string[]) => number;
  /** `hasNames`: whether all names of the entry are known already. */
  isPlace: (text: string, hasNames?: boolean) => boolean;
  /** Whether a line with one date alone may start an entry, where others have two. */
  startsWithOneDate: (text: string) => boolean;
  /** Whether the line is a remark, which never names an entry however it looks. */
  isRemark: (text: string) => boolean;
}

interface Line {
  text: string;
  width: number;
  kind: 'heading' | 'dates' | 'dated' | 'bullet' | 'text';
  dates: DatedLine | null;
  /** Whether an empty line stands above. */
  isApart: boolean;
}

const MARKDOWN_HEADING_RE = /^#{2,6}\s+/;
const MAX_HEAD = 3;
/** No printed line is wider; a longer one is a paragraph that no page has broken. */
const MAX_PRINTED_WIDTH = 150;
const MIN_PRINTED_WIDTH = 50;

function readLines(section: readonly string[], reader: EntryReader): Line[] {
  const lines = joinJapaneseRows(section);
  const filled = lines.filter((line) => line.trim());
  const hasRange = filled.some((line) => !BULLET_PREFIX_RE.test(line.trim()) && readDates(plainText(line))?.isRange);
  // Some write each job as a bullet. Then the first line tells.
  const areBulletsEntries = BULLET_PREFIX_RE.test(filled[0]?.trim() ?? '') && Boolean(readDates(plainText(filled[0]))?.isRange);
  const gaps = lines.filter((line, index) => line.trim() && index > 0 && !lines[index - 1].trim()).length;
  // Text pasted from Word may have an empty line under every line.
  const areGapsMeant = gaps < (filled.length - 1) * 0.8 || filled.length < 4;

  return lines.flatMap((line, index): Line[] => {
    const raw = line.trim();
    if (!raw) return [];
    const text = plainText(raw);
    const isHeading = MARKDOWN_HEADING_RE.test(raw);
    const isBullet = !isHeading && BULLET_PREFIX_RE.test(raw);
    const dates = readDates(text);
    const base = { text, width: lineWidth(raw), dates, isApart: areGapsMeant && index > 0 && !lines[index - 1].trim() };
    if (isDateLine(text) && (dates!.isRange || !isBullet)) return [{ ...base, kind: isHeading ? 'heading' : 'dates' }];
    if (isHeading) return [{ ...base, dates: dates?.isApart ? dates : null, kind: 'heading' }];
    if (isBullet && !areBulletsEntries) return [{ ...base, kind: 'bullet' }];

    const isAnchor =
      dates !== null && dates.isApart &&
      (dates.isRange || !hasRange || reader.startsWithOneDate(dates.withoutDate)) &&
      !reader.isRemark(dates.withoutDate) && !isSentence(dates.withoutDate, reader.kindOf(dates.withoutDate));
    return [{ ...base, kind: isAnchor ? 'dated' : isBullet ? 'bullet' : 'text' }];
  });
}

type Wrap = 'yes' | 'no' | 'maybe';

/** Whether `line` is the rest of `previous`, which the page broke. */
function wrapOf(previous: Line | undefined, line: Line, maxWidth: number): Wrap {
  if (!previous || previous.kind === 'dates' || previous.kind === 'dated' || previous.kind === 'heading') return 'no';
  if (/^(?:\p{Ll}(?!\p{Lu})|[)\]）,;&%])/u.test(line.text)) return 'yes';
  if (/[,;(&/，、]$|(?<!\p{L})(?:and|or|of|the|for|with|in|to|a|và|của|cho|với|tại|cùng|các|theo)$/iu.test(previous.text)) return 'yes';
  if (line.isApart || /[.!?。！？:：]$/.test(previous.text)) return 'no';
  if (maxWidth > MAX_PRINTED_WIDTH || maxWidth < MIN_PRINTED_WIDTH) return 'no';
  // The page breaks a line only when the next word has no room.
  const [word] = lineWidth(line.text) > line.text.length ? [line.text.slice(0, 1)] : line.text.split(/\s/);
  return previous.width + 1 + lineWidth(word) > maxWidth * 0.82 ? 'maybe' : 'no';
}

function toBody(lines: readonly Line[], maxWidth: number): BodyLine[] {
  const body: BodyLine[] = [];
  lines.forEach((line, index) => {
    const last = body.at(-1);
    if (last && line.kind === 'text' && wrapOf(lines[index - 1], line, maxWidth) !== 'no') {
      last.text = joinWrapped(last.text, line.text);
    } else {
      body.push({ text: line.text, isBullet: line.kind === 'bullet' });
    }
  });
  return body;
}

class SectionGrouper {
  private readonly groups: EntryGroup[] = [];
  /** How many lines the names take above the dates, as the first entry has it. */
  private lead: number | null = null;
  /** How many remarks stand between the names and the dates, as the first entry has it. */
  private remarks: number | null = null;
  private readonly maxWidth: number;
  private readonly lines: Line[];
  private readonly reader: EntryReader;

  constructor(lines: Line[], reader: EntryReader) {
    this.lines = lines;
    this.reader = reader;
    this.maxWidth = Math.max(0, ...lines.map(({ width }) => width));
  }

  run(): EntryGroup[] {
    for (const part of this.splitAtHeadings()) this.readPart(part);
    return this.groups;
  }

  /** A Markdown heading starts an entry, unless it goes on with the heading above it. */
  private splitAtHeadings(): Line[][] {
    const parts: Line[][] = [];
    for (const line of this.lines) {
      const part = parts.at(-1);
      const isSameHead = part?.every(({ kind }) => kind === 'heading') && this.reader.countNames(part.map(({ text }) => text)) < this.reader.slots;
      if (!part || (line.kind === 'heading' && !isSameHead)) parts.push([line]);
      else part.push(line);
    }
    return parts;
  }

  private isName({ kind, text }: Line): boolean {
    if (kind === 'heading') return true;
    if (kind !== 'text' || this.reader.isRemark(text)) return false;
    return splitColumns(text).length >= 2 || isDuration(text) || this.reader.isPlace(text) || !isSentence(text, this.reader.kindOf(text));
  }

  private readPart(part: Line[]): void {
    const isAnchor = ({ kind, dates }: Line) => kind === 'dates' || kind === 'dated' || (kind === 'heading' && dates !== null);
    const anchors = part.flatMap((line, index) => (isAnchor(line) ? [index] : []));
    if (anchors.length === 0) return this.readUndated(part);

    let start = 0;
    const before = part.slice(0, anchors[0]);
    const lastBullet = before.findLastIndex(({ kind }) => kind === 'bullet');
    if (lastBullet >= 0) {
      // An entry without dates stands above the first one with dates.
      start = anchors[0] - this.countLead(part, 0, anchors[0], 0);
      this.readUndated(part.slice(0, start));
    }

    anchors.forEach((anchor, index) => {
      const next = anchors[index + 1] ?? part.length;
      const above = part.slice(start, anchor);
      // Only the first entry can have more above it than names, an introduction for example.
      const names = above.filter((line) => this.isName(line) && !isDuration(line.text)).slice(-MAX_HEAD);
      const intro = above.filter((line) => !names.includes(line));
      const beside = part[anchor].dates!.withoutDate;
      const ownText = beside && !isDuration(beside) ? [beside] : [];
      this.lead ??= part[0].kind === 'heading' ? null : names.length;
      this.remarks ??= names.length === 0 ? 0 : above.length - 1 - above.lastIndexOf(names[names.length - 1]);

      const head = [...names.map(({ text }) => text), ...ownText];
      const nextStart = next === part.length ? next : next - this.countLead(part, anchor + 1, next, this.areNamesAbove() || this.isNextHead(part.slice(anchor + 1, next), head) ? 0 : this.missing(head));
      const rest = part.slice(anchor + 1, nextStart);
      const below = this.takeNames(rest, head);
      const done = rest.slice(below.length);
      const undated = below.length === 0 ? this.findSameShape(done, names) : done.length;
      const body = toBody(done.slice(0, undated), this.maxWidth);
      const notes = [...intro.map(({ text }) => text), ...(isDuration(beside) ? [beside] : [])];

      this.add({
        head: [...head, ...below.map(({ text }) => text)],
        leading: head.length,
        dates: part[anchor].dates,
        datedText: part[anchor].text,
        body: [...notes.map((text) => ({ text, isBullet: false })), ...body],
      });
      for (let from = undated; from < done.length; ) {
        const more = done.slice(from + names.length);
        const end = from + names.length + this.findSameShape(more, names);
        this.readUndated(done.slice(from, end));
        from = end;
      }
      start = nextStart;
    });
  }

  /**
   * Where a job without dates starts below the bullets of one with dates: its names have the same
   * kinds in the same order. Anything less may be the work of the job above, so it stays there.
   */
  private findSameShape(lines: readonly Line[], names: readonly Line[]): number {
    const kinds = names.map(({ text }) => this.reader.kindOf(text));
    if (kinds.length < this.reader.slots || kinds.includes(null)) return lines.length;
    const found = lines.findIndex((line, index) => {
      if (lines[index - 1]?.kind !== 'bullet' || wrapOf(lines[index - 1], line, this.maxWidth) !== 'no') return false;
      const next = lines[index + kinds.length];
      if (next && next.kind !== 'bullet') return false;
      const block = lines.slice(index, index + kinds.length);
      return block.length === kinds.length && block.every((item, at) => item.kind === 'text' && this.isName(item) && this.reader.kindOf(item.text) === kinds[at]);
    });
    return found < 0 ? lines.length : found;
  }

  /** Dates without a name belong to the entry they stand in: a project inside a job. */
  private add(group: EntryGroup): void {
    const last = this.groups.at(-1);
    if (group.head.length === 0 && last) {
      last.body.push({ text: group.datedText, isBullet: false }, ...group.body);
    } else {
      this.groups.push(group);
    }
  }

  /** Whether the first entry has all its names over the dates. Then a shorter one lacks a name, not a line below. */
  private areNamesAbove(): boolean {
    return (this.lead ?? 0) >= this.reader.slots;
  }

  /** Whether the few lines between two dates say the same kind of name again: two schools, one line each. */
  private isNextHead(between: readonly Line[], head: readonly string[]): boolean {
    const kind = between.length > 0 && between.length <= (this.lead ?? 0) ? this.reader.kindOf(between[0].text) : null;
    return kind !== null && head.some((text) => this.reader.kindOf(text) === kind);
  }

  private missing(head: readonly string[]): number {
    return Math.max(0, this.reader.slots - this.reader.countNames(head));
  }

  /** The names below the dates, as many as are missing above them, and one place. */
  private takeNames(rest: readonly Line[], head: readonly string[]): Line[] {
    const taken: Line[] = [];
    let hasPlace = head.some((text) => this.reader.isPlace(text));
    for (const line of rest) {
      if (!this.isName(line) || line.kind !== 'text') break;
      const hasNames = this.missing([...head, ...taken.map(({ text }) => text)]) === 0;
      if (this.reader.isPlace(line.text, hasNames)) {
        if (hasPlace) break;
        hasPlace = true;
      } else if (hasNames || (this.areNamesAbove() && this.reader.kindOf(line.text) === null)) break;
      taken.push(line);
    }
    return taken;
  }

  /** How many of the lines before `anchor` are names of the entry that has its dates there. */
  private countLead(part: readonly Line[], from: number, anchor: number, missingAbove: number): number {
    const remarks = this.countRemarks(part, from, anchor);
    const names = this.countNamesAbove(part, from, anchor - remarks, missingAbove);
    return names > 0 ? names + remarks : 0;
  }

  /** The remarks right above the dates, where the first entry has some there too. */
  private countRemarks(part: readonly Line[], from: number, anchor: number): number {
    let count = 0;
    while (count < (this.remarks ?? 0) && anchor - count > from && this.reader.isRemark(part[anchor - count - 1].text)) count += 1;
    return count;
  }

  private countNamesAbove(part: readonly Line[], from: number, anchor: number, missingAbove: number): number {
    const firstText = part.findLastIndex((line, index) => index < anchor && line.kind !== 'text') + 1;
    const hasBullets = firstText > from;
    const first = Math.max(from, firstText);
    const lead = this.lead ?? 0;
    let start = anchor;
    const line = (index: number) => part[index];
    const wrap = (index: number) => (index === from && !hasBullets ? 'no' : wrapOf(line(index - 1), line(index), this.maxWidth));

    const gap = part.findLastIndex(({ isApart }, index) => isApart && index <= anchor && index >= first);
    if (gap >= 0) {
      const block = part.slice(gap, anchor);
      if (block.length <= MAX_HEAD && block.every((item) => this.isName(item))) return block.length;
    }

    if (!hasBullets) {
      // Plain lines: the names below the dates above come first, then what was done.
      const free = anchor - first - (missingAbove > 0 ? Math.min(missingAbove, anchor - first) : 0);
      while (anchor - start < Math.min(lead, free) && this.isName(line(start - 1)) && wrap(start - 1) !== 'yes') start -= 1;
    } else {
      while (start > first && anchor - start < MAX_HEAD && this.isName(line(start - 1))) {
        const status = wrap(start - 1);
        if (status === 'yes') break;
        if (anchor - start >= lead && (status === 'maybe' || !this.isMissingBeside(part, start - 1, anchor))) break;
        start -= 1;
      }
    }
    // The first line of a heading is never the place: that one ends the entry above.
    while (start < anchor && this.reader.isPlace(line(start).text)) start += 1;
    return anchor - start;
  }

  /** Whether the words of the line are the name that the entry at `anchor` lacks. */
  private isMissingBeside(part: readonly Line[], index: number, anchor: number): boolean {
    if (this.reader.kindOf(part[index].text) === null) return false;
    const beside = part[anchor].dates?.withoutDate;
    const known = [...part.slice(index + 1, anchor).map(({ text }) => text), ...(beside ? [beside] : [])];
    return this.missing([...known, ...this.takeNames(part.slice(anchor + 1), known).map(({ text }) => text)]) > 0;
  }

  /** Without dates a new entry needs a heading, or a name on its own after an empty line or the bullets. */
  private readUndated(part: readonly Line[]): void {
    let index = 0;
    while (index < part.length) {
      const names: Line[] = [];
      while (index < part.length && names.length < MAX_HEAD && this.isUndatedName(part[index], names)) names.push(part[index++]);
      if (names.length === 0) names.push(part[index++]);
      const start = index;
      while (index < part.length && !this.startsUndated(part, index)) index += 1;
      this.add({
        head: names.map(({ text }) => text),
        leading: names.length,
        dates: null,
        datedText: '',
        body: toBody(part.slice(start, index), this.maxWidth),
      });
    }
  }

  private isUndatedName(line: Line, names: readonly Line[]): boolean {
    if (!this.isName(line)) return false;
    const head = names.map(({ text }) => text);
    return this.reader.isPlace(line.text) ? names.length > 0 : this.missing(head) > 0;
  }

  private startsUndated(part: readonly Line[], index: number): boolean {
    const line = part[index];
    const previous = part[index - 1];
    if (line.kind !== 'text' || !this.isName(line) || wrapOf(previous, line, this.maxWidth) !== 'no') return false;
    if (line.isApart) return true;
    return previous.kind !== 'text' && /[.!?。]$/.test(previous.text) && this.reader.kindOf(line.text) !== null;
  }
}

export function groupEntries(section: readonly string[], reader: EntryReader): EntryGroup[] {
  return new SectionGrouper(readLines(section, reader), reader).run();
}
