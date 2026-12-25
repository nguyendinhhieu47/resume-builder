/**
 * @file pdf-layout.ts
 * @description The text of a PDF page as a person reads it: column by column, without the page
 * numbers in its margins.
 */

import { readMargin } from './page-chrome.ts';
import { readInOrder } from './pdf-columns.ts';
import { splitAtGaps, textOfPart, textOfRow, toRows, type PositionedPdfSpan } from './pdf-rows.ts';

export type { PositionedPdfSpan } from './pdf-rows.ts';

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

  return { lines: readInOrder(body, pageWidth, pageHeight).map(textOfRow).filter(Boolean), margins };
}

export const reconstructPdfPageLines = (
  spans: readonly PositionedPdfSpan[],
  pageWidth?: number,
  pageHeight?: number
): string[] => reconstructPdfPage(spans, pageWidth, pageHeight).lines;
