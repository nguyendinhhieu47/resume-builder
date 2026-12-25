/**
 * @file contact-layout.ts
 * @description Pure layout helpers for PDF header contact items so wrapping across lines
 * never leaves dangling separators (`•`, `|`, `·`) or splits labels from values (`LinkedIn: @handle`).
 */

export type ContactFontCategory = 'serif' | 'sans' | 'mono';

/** Chinese, Japanese and Korean characters and full-width punctuation: about as wide as they are high. */
const WIDE_CHAR = /[\u1100-\u11FF\u2E80-\u9FFF\uA960-\uA97F\uAC00-\uD7FF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF\u{20000}-\u{3FFFF}]/u;

/** True when a text may hold long runs without a space that a line can still break anywhere. */
export function hasWideText(text: string): boolean {
  return WIDE_CHAR.test(text);
}

/** True for a name written without spaces, longer than any word: the engine widens a row or a column to it. */
export function hasLongRun(name: string | null | undefined): boolean {
  return /\S{40}/.test(name ?? '');
}

/**
 * Replaces spaces inside short or label-prefixed contact items with non-breaking spaces (`\u00A0`)
 * so `Label: @handle` or `+84 819 530 009` stays intact on a single line.
 */
export function keepContactItemTogether(item: string): string {
  const trimmed = item.trim();
  if (!trimmed) return '';

  const withGluedLabel = trimmed.replace(/:\s+/g, ':\u00A0');
  if (withGluedLabel.length <= 32) {
    return withGluedLabel.replace(/\s+/g, '\u00A0');
  }
  return withGluedLabel;
}

/**
 * Estimates single-line text width in PDF points for greedy contact row packing.
 */
export function estimatePdfTextWidthPt(
  text: string,
  fontSize: number,
  fontCategory: ContactFontCategory
): number {
  if (!text) return 0;

  if (fontCategory === 'mono') {
    let units = 0;
    for (const ch of text) {
      units += WIDE_CHAR.test(ch) ? 1.05 : 0.6;
    }
    return units * fontSize;
  }

  let units = 0;
  for (const ch of text) {
    if (WIDE_CHAR.test(ch)) {
      units += 1.02;
    } else if (ch === '•') {
      units += 0.45;
    } else if (/[WMQ@%&]/.test(ch)) {
      units += 0.82;
    } else if (/[A-Z]/.test(ch)) {
      units += 0.66;
    } else if (/[\s.,:;!|'/\\()[\]-]/.test(ch)) {
      units += 0.33;
    } else {
      units += 0.54;
    }
  }
  return units * fontSize;
}

/** Room for one line and the width a text takes, both in points. */
export interface LineRoom {
  maxWidthPt: number;
  widthOf: (text: string) => number;
}

export function lineRoom(widthPt: number, fontSize: number, fontCategory: ContactFontCategory): LineRoom {
  return {
    // The estimate can be a little short for a word full of wide letters.
    maxWidthPt: widthPt * 0.95,
    widthOf: (text) => estimatePdfTextWidthPt(text, fontSize, fontCategory),
  };
}

export interface PackContactLinesOptions {
  maxWidthPt: number;
  fontSize: number;
  fontCategory: ContactFontCategory;
  separator?: string;
}

/**
 * Packs contact strings into explicit lines within `maxWidthPt`, keeping each item intact
 * and preventing dangling leading/trailing separators at line wraps.
 */
export function packContactLines(
  contacts: readonly string[],
  options: PackContactLinesOptions
): string[][] {
  const { maxWidthPt, fontSize, fontCategory, separator = '  •  ' } = options;
  const cleaned = contacts.map(keepContactItemTogether).filter(Boolean);
  if (cleaned.length === 0) return [];

  const effectiveMaxWidth = Math.max(80, maxWidthPt * 0.92);
  const sepWidth = estimatePdfTextWidthPt(separator, fontSize, fontCategory);

  const lines: string[][] = [];
  let currentLine: string[] = [];
  let currentWidth = 0;

  for (const item of cleaned) {
    const itemWidth = estimatePdfTextWidthPt(item, fontSize, fontCategory);
    if (currentLine.length === 0) {
      currentLine.push(item);
      currentWidth = itemWidth;
      continue;
    }

    if (currentWidth + sepWidth + itemWidth <= effectiveMaxWidth) {
      currentLine.push(item);
      currentWidth += sepWidth + itemWidth;
    } else {
      lines.push(currentLine);
      currentLine = [item];
      currentWidth = itemWidth;
    }
  }

  if (currentLine.length > 0) {
    lines.push(currentLine);
  }

  return lines;
}
