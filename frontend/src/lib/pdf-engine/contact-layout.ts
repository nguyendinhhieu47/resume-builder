/**
 * @file contact-layout.ts
 * @description Pure layout helpers for PDF header contact items so wrapping across lines
 * never leaves dangling separators (`•`, `|`, `·`) or splits labels from values (`LinkedIn: @handle`).
 */

export type ContactFontCategory = 'serif' | 'sans' | 'mono';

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
      units += /[\u3000-\u9FFF\uAC00-\uD7AF\uFF00-\uFFEF]/.test(ch) ? 1.05 : 0.6;
    }
    return units * fontSize;
  }

  let units = 0;
  for (const ch of text) {
    if (/[\u3000-\u9FFF\uAC00-\uD7AF\uFF00-\uFFEF]/.test(ch)) {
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
