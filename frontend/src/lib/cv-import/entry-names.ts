/**
 * @file entry-names.ts
 * @description Takes the names of an entry (position and company, degree and school) and its place
 * out of the lines of its heading, in the order they stand.
 */

import type { Labels } from './field-labels.ts';
import { isPlace } from './line-kind.ts';
import { splitColumns, stripMarkdownFormatting } from './text-lines.ts';

export interface EntryName<Kind extends string> {
  text: string;
  kind: Kind | null;
  /** Said by a label: "Công ty: Sao Mai". */
  isLabelled: boolean;
}

export interface EntryNames<Kind extends string> {
  names: EntryName<Kind>[];
  place: string;
}

export interface NameReader<Kind extends string> {
  /** How many names there are to find. */
  slots: number;
  kindOf: (text: string) => Kind | null;
  labels: Labels<Kind>;
  /** A name with a comma of its own: "Bachelor of Science, Biology". */
  kindWithComma?: Kind;
}

const SEPARATORS = [' — ', ' – ', ' | ', ' @ ', ' - ', ' · ', ' • ', ' tại ', ' at '];

/** Splits a place off the end: "Sao Mai, Đà Nẵng", "Sao Mai | Austin, TX". */
export function splitPlace(text: string): { text: string; place: string } {
  const cuts = [...text.matchAll(/\s{2,}|\u3000|\s+[|·•—–-]\s+|\s*[,，]\s*/g)];
  for (const cut of cuts) {
    const place = text.slice(cut.index + cut[0].length).trim();
    if (cut.index > 0 && isPlace(place)) return { text: text.slice(0, cut.index).trim(), place };
  }
  return { text, place: '' };
}

/** "株式会社みどり商事　営業部 主任": the space is as wide as a letter. Inside "営業部　主任" it parts nothing. */
function splitAtWideSpace<Kind extends string>(line: string, kindOf: (text: string) => Kind | null): string[] {
  const cuts = [...line.matchAll(/\u3000+/g)].map(({ index, 0: space }) => [line.slice(0, index).trim(), line.slice(index + space.length).trim()]);
  const isOrganization = (kind: Kind | null) => kind === 'company' || kind === 'school';
  return cuts.find((parts) => {
    const [a, b] = parts.map(kindOf);
    return a !== b && (isOrganization(a) || isOrganization(b));
  }) ?? [line];
}

/** One line that may hold both names, as "Kế toán — Sao Mai" or "Sao Mai, Kế toán". */
function splitNames<Kind extends string>(line: string, { kindOf, kindWithComma }: NameReader<Kind>): string[] {
  const columns = splitColumns(line);
  if (columns.length >= 2) return columns;
  const halves = splitAtWideSpace(line, kindOf);
  if (halves.length === 2) return halves;
  const pipes = line.split(/\s+\|\s+/).filter(Boolean);
  const separator = SEPARATORS.find((candidate) => line.indexOf(candidate) > 0);
  if (separator === ' | ' && pipes.length > 2) return pipes;

  const splitAt = (at: number, length: number) => [line.slice(0, at).trim(), line.slice(at + length).trim()].filter(Boolean);
  if (separator) {
    const parts = splitAt(line.indexOf(separator), separator.length);
    const kinds = parts.map(kindOf);
    // "Đại học Kinh tế - Đại học Sông Hàn" is one school.
    return kinds[0] !== null && kinds[0] === kinds[1] ? [line] : parts;
  }
  const comma = line.search(/[,，]/);
  if (comma > 0) {
    const parts = splitAt(comma, 1);
    const [first, second] = parts.map(kindOf);
    const isOwnComma = first !== null && first === kindWithComma && second === null;
    if (!isOwnComma && (first !== second || first === null)) return parts;
  }
  return [line];
}

/** Where the lines are enough for the names, each line is one name, whatever signs it has inside. */
export function readNames<Kind extends string>(
  lines: readonly string[],
  reader: NameReader<Kind>
): EntryNames<Kind> {
  const { slots, kindOf, labels } = reader;
  const names: EntryName<Kind>[] = [];
  let place = '';
  const addPlace = (text: string) => {
    place = [place, text].filter(Boolean).join(', ');
  };

  const plain: string[] = [];
  for (const line of lines) {
    const label = labels.find(([pattern]) => pattern.test(line));
    const value = label ? line.replace(label[0], '').trim() : '';
    if (label && value) {
      if (label[1] === 'place') addPlace(value);
      else names.push({ text: value, kind: label[1], isLabelled: true });
    } else if (isPlace(line, !place && names.length + plain.length >= slots)) addPlace(line);
    else plain.push(line);
  }

  const isOneNameEach = plain.length + names.length >= slots;
  for (const line of plain) {
    const parts = isOneNameEach ? splitColumns(line) : splitNames(line, reader);
    const [name, ...others] = parts;
    const cut = parts.length === 1 && (isOneNameEach || names.length > 0 || plain.length === 1) ? splitPlace(name) : { text: name, place: '' };
    names.push({ text: cut.text, kind: kindOf(cut.text), isLabelled: false });
    if (cut.place) addPlace(cut.place);
    for (const other of others) {
      if (isPlace(other) || (isOneNameEach && !place)) addPlace(other);
      else names.push({ text: other, kind: kindOf(other), isLabelled: false });
    }
  }
  return { names, place };
}

/** Name and position of a referee, who has no dates and one line. */
export function splitRoleAndOrg(headerText: string): { primary: string; secondary: string } {
  const clean = stripMarkdownFormatting(headerText)
    .replace(/^#{1,6}\s+/, '')
    .trim();

  const cols = splitColumns(clean);
  if (cols.length >= 2) {
    return { primary: cols[0], secondary: cols.slice(1).join(' · ') };
  }

  for (const sep of [' — ', ' – ', ' | ', ' @ ', ' - ', ' tại ', ' at ']) {
    const idx = clean.indexOf(sep);
    if (idx > 0) {
      return {
        primary: clean.slice(0, idx).trim(),
        secondary: clean.slice(idx + sep.length).trim(),
      };
    }
  }
  const commaIdx = clean.indexOf(',');
  if (commaIdx > 0) {
    return {
      primary: clean.slice(0, commaIdx).trim(),
      secondary: clean.slice(commaIdx + 1).trim(),
    };
  }
  return { primary: clean, secondary: '' };
}
