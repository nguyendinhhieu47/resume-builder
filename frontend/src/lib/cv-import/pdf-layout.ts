/**
 * @file pdf-layout.ts
 * @description Geometry-aware PDF text reconstruction modeled after Reactive Resume's
 * `pdf-lines.ts`: preserves column/field gaps (`gap > 1.5 * fontSize` -> `"  "`),
 * splits 2-column layouts cleanly, and takes the page numbers out of the margins.
 */

import { readMargin } from './page-chrome.ts';

export interface PositionedPdfSpan {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
}

type Row = PositionedPdfSpan[];

/** The spans by line, from the top; each line from the left. */
function toRows(spans: readonly PositionedPdfSpan[]): Row[] {
  const rows: Row[] = [];
  for (const span of [...spans].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.at(-1);
    const height = row ? row.reduce((sum, { height: h }) => sum + (h || 10), 0) / row.length : 0;
    if (row && Math.abs(row[0].y - span.y) <= Math.max(3, height * 0.35)) row.push(span);
    else rows.push([span]);
  }
  return rows.map((row) => row.sort((a, b) => a.x - b.x));
}

/** The parts of a line that stand apart from each other: a title, and its dates at the right. */
function splitAtGaps(row: Row): Row[] {
  const parts: Row[] = [];
  row.forEach((span, index) => {
    const previous = row[index - 1];
    const gap = previous ? span.x - (previous.x + previous.width) : 0;
    const size = Math.max(previous?.height ?? 0, span.height, 9);
    if (index === 0 || gap > Math.max(size * 1.5, 10)) parts.push([span]);
    else parts[parts.length - 1].push(span);
  });
  return parts;
}

function textOfPart(part: Row): string {
  let text = '';
  part.forEach((span, index) => {
    const previous = part[index - 1];
    const gap = previous ? span.x - (previous.x + previous.width) : 0;
    const size = Math.max(previous?.height ?? 0, span.height, 9);
    if (gap > Math.max(size * 0.22, 1.8) && !/\s$/.test(text) && !/^\s/.test(span.text)) text += ' ';
    text += span.text;
  });
  return text.trim();
}

const textOfRow = (row: Row): string => splitAtGaps(row).map(textOfPart).filter(Boolean).join('  ');

const toLines = (spans: readonly PositionedPdfSpan[]): string[] => toRows(spans).map(textOfRow).filter(Boolean);

/** Takes the page numbers out of the margins, and the name beside them. */
function splitMargins(spans: readonly PositionedPdfSpan[], pageHeight: number): { body: PositionedPdfSpan[]; margins: string[] } {
  const rows = toRows(spans);
  const margins: string[] = [];
  const body = rows.flatMap((row, index) => {
    const isBottom = row[0].y < 68;
    if (!isBottom && row[0].y <= pageHeight - 28) return row;
    const parts = splitAtGaps(row).map((part) => ({ part, beside: readMargin(textOfPart(part)) }));
    if (parts.every(({ beside }) => beside === null)) return row;
    const neighbour = rows[index + (isBottom ? -1 : 1)];
    // The end of a side column may stand at the height of the page number.
    const isAlone = !neighbour || Math.abs(neighbour[0].y - row[0].y) > Math.max(...row.map(({ height }) => height), 10) * 2;
    return parts.flatMap(({ part, beside }) => {
      if (beside === null && !isAlone) return part;
      margins.push(beside ?? textOfPart(part));
      return [];
    });
  });
  return { body, margins: margins.filter(Boolean) };
}

function countDistinctRows(spans: readonly PositionedPdfSpan[]): number {
  const ys = [...spans].sort((a, b) => b.y - a.y);
  let count = 0;
  let lastY = Number.POSITIVE_INFINITY;
  for (const s of ys) {
    if (Math.abs(lastY - s.y) > 4) {
      count++;
      lastY = s.y;
    }
  }
  return count;
}

function detectTwoColumnSplitX(
  bodySpans: readonly PositionedPdfSpan[],
  pageWidth: number
): number | null {
  if (bodySpans.length < 10) return null;

  const minX = pageWidth * 0.24;
  const maxX = pageWidth * 0.76;

  // Collect candidate vertical gaps between adjacent spans along X
  const xSorted = [...bodySpans].sort((a, b) => a.x - b.x);
  let runningMaxRight = 0;
  const candidates: number[] = [];

  for (const span of xSorted) {
    if (runningMaxRight > 0 && span.x - runningMaxRight >= 12) {
      const mid = (runningMaxRight + span.x) / 2;
      if (mid >= minX && mid <= maxX) {
        candidates.push(mid);
      }
    }
    runningMaxRight = Math.max(runningMaxRight, span.x + span.width);
  }

  for (const splitX of candidates) {
    const crosses = bodySpans.some((s) => s.x < splitX - 4 && s.x + s.width > splitX + 4);
    if (crosses) continue;

    const left = bodySpans.filter((s) => s.x + s.width / 2 < splitX);
    const right = bodySpans.filter((s) => s.x + s.width / 2 >= splitX);
    if (left.length < bodySpans.length * 0.2 || right.length < bodySpans.length * 0.2) {
      continue;
    }

    if (countDistinctRows(left) >= 4 && countDistinctRows(right) >= 4) {
      return splitX;
    }
  }

  return null;
}

export interface PdfPageText {
  lines: string[];
  /** What stood beside a page number, such as the name of the person. It is no part of the lines. */
  margins: string[];
}

export function reconstructPdfPage(
  rawSpans: readonly PositionedPdfSpan[],
  pageWidth = 595,
  pageHeight = 842
): PdfPageText {
  const { body, margins } = splitMargins(rawSpans.filter(({ text }) => text?.trim()), pageHeight);

  // Check if there's a full-width top header region (above y = pageHeight - 135)
  const headerCutoffY = pageHeight - 135;
  const belowHeader = body.filter((s) => s.y < headerCutoffY);
  const splitX = detectTwoColumnSplitX(belowHeader, pageWidth);
  if (splitX === null) return { lines: toLines(body), margins };
  const isLeft = (s: PositionedPdfSpan) => s.x + s.width / 2 < splitX;
  return {
    lines: [
      ...toLines(body.filter((s) => s.y >= headerCutoffY)),
      ...toLines(belowHeader.filter(isLeft)),
      ...toLines(belowHeader.filter((s) => !isLeft(s))),
    ],
    margins,
  };
}

export const reconstructPdfPageLines = (
  spans: readonly PositionedPdfSpan[],
  pageWidth?: number,
  pageHeight?: number
): string[] => reconstructPdfPage(spans, pageWidth, pageHeight).lines;
