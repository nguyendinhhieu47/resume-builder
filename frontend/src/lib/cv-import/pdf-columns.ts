/**
 * @file pdf-columns.ts
 * @description Finds the two columns of a page and the header over them, so that each column is read
 * from top to bottom.
 */

import { isDateLine } from './date-range.ts';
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

/** Dates and places at the side of the jobs, each at the height of its job: they are no column. */
function areDatesBeside(rows: readonly Row[], others: readonly Row[]): boolean {
  const beside = rows.filter((row) => {
    const text = textOfRow(row);
    return (isDateLine(text) || isPlace(text)) && others.some((other) => Math.abs(other[0].y - row[0].y) <= 3);
  });
  return beside.length > rows.length / 2;
}

function areColumns(left: readonly PositionedPdfSpan[], right: readonly PositionedPdfSpan[]): boolean {
  const total = left.length + right.length;
  if (total < 10 || Math.min(left.length, right.length) < total * 0.2) return false;
  const [a, b] = [toRows(left), toRows(right)];
  return a.length >= MIN_ROWS && b.length >= MIN_ROWS && !areDatesBeside(a, b) && !areDatesBeside(b, a);
}

/** The lines of a column before its first heading: the name of the person, or what goes on from the page before. */
const introOf = (rows: readonly Row[]): number => {
  const heading = rows.findIndex((row) => detectHeading(textOfRow(row)) !== null);
  return heading < 0 ? rows.length : heading;
};

const sizeOf = (rows: readonly Row[]): number => Math.max(0, ...rows.flat().map(({ height }) => height));

const widthOf = (rows: readonly Row[]): number => {
  const spans = rows.flat();
  return Math.max(...spans.map(({ x, width }) => x + width)) - Math.min(...spans.map(({ x }) => x));
};

/**
 * The header, then what stands over the first heading of each column, the name first, then the side
 * column and the main one. The main one is last because the next page goes on with it.
 */
function orderColumns(header: readonly Row[], left: readonly Row[], right: readonly Row[]): Row[] {
  const intros = [left, right].map((rows) => rows.slice(0, introOf(rows)));
  // Without any heading there are only two lists: they stay as they are.
  const hasHeadings = intros[0].length < left.length && intros[1].length < right.length;
  if (!hasHeadings) return [...header, ...left, ...right];
  intros.sort((a, b) => sizeOf(b) - sizeOf(a));
  const bodies = [left, right].map((rows) => rows.slice(introOf(rows)));
  if (widthOf(bodies[0]) > widthOf(bodies[1]) * 1.35) bodies.reverse();
  return [...header, ...intros.flat(), ...bodies.flat()];
}

/** The rows of a page in the order they are read. The whole page is tried first, then less and less of it. */
export function readInOrder(spans: readonly PositionedPdfSpan[], pageWidth: number, pageHeight: number): Row[] {
  const rows = toRows(spans);
  for (let from = 0; from < rows.length && rows[0][0].y - rows[from][0].y <= pageHeight * MAX_HEADER; from++) {
    const below = rows.slice(from).flat();
    for (const x of emptyStrips(below, pageWidth)) {
      const left = below.filter(isLeftOf(x));
      const right = below.filter((span) => !isLeftOf(x)(span));
      if (areColumns(left, right)) return orderColumns(rows.slice(0, from), toRows(left), toRows(right));
    }
  }
  return rows;
}
