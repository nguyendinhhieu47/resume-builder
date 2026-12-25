/**
 * @file pdf-layout.ts
 * @description Geometry-aware PDF text reconstruction modeled after Reactive Resume's
 * `pdf-lines.ts`: preserves column/field gaps (`gap > 1.5 * fontSize` -> `"  "`),
 * splits 2-column layouts cleanly, and strips repeating page chrome / footers.
 */

export interface PositionedPdfSpan {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
}

const CHROME_PATTERNS: readonly RegExp[] = [
  /\bpage\s+\d+\s+of\s+\d+\b/i,
  /\btrang\s+\d+(?:\s*(?:\/|trên|của)\s*\d+)?\b/i,
  /[—–-]\s*(?:confidential\s+resume|hồ\s+sơ\s+bảo\s+mật|curriculum\s+vitae)\b/i,
  /^(?:confidential\s+resume|hồ\s+sơ\s+bảo\s+mật)$/i,
  // Three digits at most: "05/2018" is a date.
  /^(?:page\s*\d+|\d{1,3}\s*\/\s*\d{1,3})$/i,
];

export function isPageChromeLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  return CHROME_PATTERNS.some((re) => re.test(trimmed));
}

function joinColumnSpans(spans: readonly PositionedPdfSpan[]): string[] {
  if (spans.length === 0) return [];
  const sorted = [...spans].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: PositionedPdfSpan[][] = [];

  for (const span of sorted) {
    const lastRow = rows[rows.length - 1];
    if (!lastRow) {
      rows.push([span]);
      continue;
    }
    const avgHeight =
      lastRow.reduce((sum, s) => sum + (s.height || 10), 0) / lastRow.length;
    const tol = Math.max(3, avgHeight * 0.35);
    if (Math.abs(lastRow[0].y - span.y) > tol) {
      rows.push([span]);
    } else {
      lastRow.push(span);
    }
  }

  const lines: string[] = [];
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    let line = '';
    let prev: PositionedPdfSpan | null = null;

    for (const span of row) {
      if (prev) {
        const gap = span.x - (prev.x + prev.width);
        const fs = Math.max(prev.height || 0, span.height || 0, 9);
        if (gap > Math.max(fs * 1.5, 10)) {
          if (!line.endsWith('  ')) {
            line = `${line.trimEnd()}  `;
          }
        } else if (
          gap > Math.max(fs * 0.22, 1.8) &&
          !/\s$/.test(line) &&
          !/^\s/.test(span.text)
        ) {
          line += ' ';
        }
      }
      line += span.text;
      prev = span;
    }

    const cleaned = line.trim();
    if (cleaned && !isPageChromeLine(cleaned)) {
      lines.push(cleaned);
    }
  }

  return lines;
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

export function reconstructPdfPageLines(
  rawSpans: readonly PositionedPdfSpan[],
  pageWidth = 595,
  pageHeight = 842
): string[] {
  const spans = rawSpans.filter((s) => s.text && s.text.trim().length > 0);
  if (spans.length === 0) return [];

  // Strip margin page-chrome bands before body geometry analysis
  const bodyCandidateSpans = spans.filter((s) => {
    if (s.y < 68 || s.y > pageHeight - 28) {
      return !isPageChromeLine(s.text);
    }
    return true;
  });

  // Check if there's a full-width top header region (above y = pageHeight - 135)
  const headerCutoffY = pageHeight - 135;
  const belowHeader = bodyCandidateSpans.filter((s) => s.y < headerCutoffY);
  const aboveHeader = bodyCandidateSpans.filter((s) => s.y >= headerCutoffY);

  const splitX = detectTwoColumnSplitX(belowHeader, pageWidth);
  if (splitX !== null) {
    const headerLines = joinColumnSpans(aboveHeader);
    const leftLines = joinColumnSpans(belowHeader.filter((s) => s.x + s.width / 2 < splitX));
    const rightLines = joinColumnSpans(belowHeader.filter((s) => s.x + s.width / 2 >= splitX));
    return [...headerLines, ...leftLines, ...rightLines];
  }

  return joinColumnSpans(bodyCandidateSpans);
}
