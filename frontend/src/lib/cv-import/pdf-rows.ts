/**
 * @file pdf-rows.ts
 * @description The pieces of text of a PDF page put together to lines. A wide gap, as before dates at
 * the right, becomes two spaces.
 */

export interface PositionedPdfSpan {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
}

export type Row = PositionedPdfSpan[];

/** The spans by line, from the top; each line from the left. */
export function toRows(spans: readonly PositionedPdfSpan[]): Row[] {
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
export function splitAtGaps(row: Row): Row[] {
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

export function textOfPart(part: Row): string {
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

export const textOfRow = (row: Row): string => splitAtGaps(row).map(textOfPart).filter(Boolean).join('  ');
