/**
 * @file pdf-columns.ts
 * @description Finds the two columns of a page and the header over them, so that each column is read
 * from top to bottom.
 */

import { isDateLine } from './date-range.ts';
import { isTableHeader } from './field-labels.ts';
import { isPlace } from './line-kind.ts';
import { textOfRow, toRows, type PositionedPdfSpan, type Row } from './pdf-rows.ts';
import { detectHeading } from './section-headings.ts';

const MIN_GAP = 12;
const MIN_ROWS = 4;
/** A header takes no more of the page's height than this. */
const MAX_HEADER = 0.45;

const isLeftOf = (x: number) => (span: PositionedPdfSpan) => span.x + span.width / 2 < x;

/** The middles of the empty strips that go from the top of `spans` to their end. */
function emptyStrips(spans: readonly PositionedPdfSpan[], pageWidth: number): number[] {
  const strips: number[] = [];
  let right = 0;
  for (const span of [...spans].sort((a, b) => a.x - b.x)) {
    const middle = (right + span.x) / 2;
    if (right > 0 && span.x - right >= MIN_GAP && middle >= pageWidth * 0.24 && middle <= pageWidth * 0.76) strips.push(middle);
    right = Math.max(right, span.x + span.width);
  }
  return strips;
}

const isHeading = (row: Row): boolean => detectHeading(textOfRow(row)) !== null;

/**
 * Dates and places at the side of the jobs, each at the height of its job, are no column. Neither are
 * headings with nothing under them: they stand in the middle of the page, or beside their sections.
 */
function isOnlyBeside(rows: readonly Row[], others: readonly Row[]): boolean {
  const isDateBeside = (row: Row) => {
    const text = textOfRow(row);
    return (isDateLine(text) || isPlace(text)) && others.some((other) => Math.abs(other[0].y - row[0].y) <= 3);
  };
  const beside = rows.filter(isDateBeside).length;
  const rest = rows.filter((row) => !isDateBeside(row));
  const empty = rest.filter((row, index) => isHeading(row) && (index === rest.length - 1 || isHeading(rest[index + 1]))).length;
  return beside + empty > rows.length / 2;
}

function areColumns(left: readonly PositionedPdfSpan[], right: readonly PositionedPdfSpan[]): boolean {
  const total = left.length + right.length;
  if (total < 10) return false;
  const [a, b] = [toRows(left), toRows(right)];
  // Few lines beside many are a column only when both have sections of their own.
  if (Math.min(left.length, right.length) < total * 0.2 && !(a.some(isHeading) && b.some(isHeading))) return false;
  return a.length >= MIN_ROWS && b.length >= MIN_ROWS && !isOnlyBeside(a, b) && !isOnlyBeside(b, a);
}

/** The lines of a column before its first heading: the name of the person, or what goes on from the page before. */
const introOf = (rows: readonly Row[]): number => {
  const heading = rows.findIndex(isHeading);
  return heading < 0 ? rows.length : heading;
};

const sizeOf = (rows: readonly Row[]): number => Math.max(0, ...rows.flat().map(({ height }) => height));

const widthOf = (rows: readonly Row[]): number => {
  const spans = rows.flat();
  return Math.max(...spans.map(({ x, width }) => x + width)) - Math.min(...spans.map(({ x }) => x));
};

/**
 * The lines of a column. The name in large letters at its top is one line, also where the column was
 * too narrow for it or where the address stands beside it.
 */
function toLines(rows: readonly Row[]): string[] {
  const intro = rows.slice(0, introOf(rows));
  const size = sizeOf(intro);
  const usual = sizeOf(rows.slice(intro.length));
  const isLarge = ({ height }: PositionedPdfSpan) => height >= size * 0.95;
  const first = intro.findIndex((row) => row.some(isLarge));
  if (first < 0 || size < usual * 1.25) return rows.map(textOfRow).filter(Boolean);

  const width = widthOf(rows);
  let name = '';
  let end = first;
  for (; end < intro.length; end++) {
    const part = intro[end].filter(isLarge);
    const text = textOfRow(part);
    const isBroken = end > first && widthOf([intro[end - 1].filter(isLarge)]) + (widthOf([part]) * text.split(' ')[0].length) / text.length > width * 0.95;
    if (part.length === 0 || (end > first && !isBroken)) break;
    name = `${name} ${text}`.trim();
  }
  const beside = intro.slice(first, end).map((row) => row.filter((span) => !isLarge(span)));
  // Some designs set the title over the name.
  return [name, ...rows.slice(0, first).map(textOfRow), ...beside.map(textOfRow), ...rows.slice(end).map(textOfRow)].filter(Boolean);
}

/**
 * The header, then what stands over the first heading of each column, the name first, then the side
 * column and the main one. The main one is last because the next page goes on with it.
 */
function orderColumns(header: readonly Row[], left: readonly Row[], right: readonly Row[]): string[] {
  const columns = [left, right].map((rows) => {
    const lines = toLines(rows);
    const body = rows.slice(introOf(rows)).map(textOfRow).filter(Boolean);
    return { intro: lines.slice(0, lines.length - body.length), body, size: sizeOf(rows.slice(0, introOf(rows))), width: widthOf(rows) };
  });
  // Without any heading there are only two lists: they stay as they are.
  if (columns.some(({ body }) => body.length === 0)) return [...toLines(header), ...columns.flatMap(({ intro, body }) => [...intro, ...body])];
  const intros = [...columns].sort((a, b) => b.size - a.size).flatMap(({ intro }) => intro);
  const [a, b] = columns;
  const bodies = a.width > b.width * 1.35 ? [b, a] : [a, b];
  return [...toLines(header), ...intros, ...bodies.flatMap(({ body }) => body)];
}

/** The lines of a page in the order they are read. The whole page is tried first, then less and less of it. */
export function readInOrder(spans: readonly PositionedPdfSpan[], pageWidth: number, pageHeight: number): string[] {
  const rows = toRows(spans);
  // The cells of a table over the whole page are read row by row.
  if (rows.some((row) => isTableHeader(textOfRow(row)))) return toLines(rows);
  for (let from = 0; from < rows.length && rows[0][0].y - rows[from][0].y <= pageHeight * MAX_HEADER; from++) {
    const below = rows.slice(from).flat();
    for (const x of emptyStrips(below, pageWidth)) {
      const isLeft = isLeftOf(x);
      const left = below.filter(isLeft);
      const right = below.filter((span) => !isLeft(span));
      const headings = toRows(left);
      if (headings.length >= 3 && headings.every(isHeading)) {
        // Each heading stands beside the first line of its section, and is read before it.
        const parted = rows.slice(from).flatMap((row) => [row.filter(isLeft), row.filter((span) => !isLeft(span))]).filter((row) => row.length > 0);
        return toLines([...rows.slice(0, from), ...parted]);
      }
      if (areColumns(left, right)) return orderColumns(rows.slice(0, from), toRows(left), toRows(right));
    }
  }
  return toLines(rows);
}
