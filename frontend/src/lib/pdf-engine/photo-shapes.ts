import { estimatePdfTextWidthPt, type ContactFontCategory } from './contact-layout.ts';
import { bestInk, contrastRatio, readableInk } from './template-colors.ts';
import { isLightHex } from './template-specs.ts';

/**
 * Text colours for a coloured header: dark on light backgrounds, white on dark ones, or `chosen` for
 * all of it. The smaller text falls back to a stronger ink where its own is too pale.
 */
export function resolvePhotoInks(bgHex: string, chosen?: string): { ink: string; subInk: string } {
  if (chosen) return { ink: chosen, subInk: chosen };
  const usual = isLightHex(bgHex) ? { ink: '#111827', subInk: '#4b5563' } : { ink: '#ffffff', subInk: '#e5e7eb' };
  return {
    ink: contrastRatio(usual.ink, bgHex) >= 3 ? usual.ink : bestInk(bgHex),
    subInk: readableInk(bgHex, usual.subInk, usual.ink, '#111827'),
  };
}

/** Splits a full name for two-weight display: the last word (Vietnamese given name) is bold. */
export function splitNameForTwoWeights(fullName: string): { light: string; bold: string } {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { light: '', bold: '' };
  return { light: words.slice(0, -1).join(' '), bold: words[words.length - 1] };
}

/** Five-pointed star as SVG polygon points (10 vertices, first one straight up). */
export function starPolygonPoints(cx: number, cy: number, outerR: number, innerRatio = 0.45): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? outerR : outerR * innerRatio;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.round((cx + rad * Math.cos(angle)) * 100) / 100;
    const y = Math.round((cy + rad * Math.sin(angle)) * 100) / 100;
    pts.push(`${x},${y}`);
  }
  return pts.join(' ');
}

/**
 * Caps letter spacing at 9% of the font size. Wider tracking makes PDF text extractors
 * (pdf.js splits glyphs once the gap exceeds ~0.102 x font size, and applicant tracking
 * systems behave alike) read "HỌC VẤN" as "H Ọ C V Ấ N".
 */
export function readableTracking(fontSizePt: number, letterSpacingPt: number): number {
  return Math.min(letterSpacingPt, Math.floor(fontSizePt * 9) / 100);
}

export interface DiagonalHeaderMetrics {
  name: string;
  title: string;
  contacts: readonly string[];
  textWidthPt: number;
  nameFs: number;
  baseFs: number;
  fontCategory: ContactFontCategory;
  avatarPt: number;
  bleedTop: number;
}

/** The diagonal header's usual height below the top margin, kept whenever the content fits. */
const DIAGONAL_BASE_PT = 128;
/** Breathing room kept above and below the text block in total. */
const DIAGONAL_PADDING_PT = 36;

function wrappedLines(text: string, fs: number, trackingPt: number, widthPt: number, cat: ContactFontCategory): number {
  if (!text) return 0;
  const width = estimatePdfTextWidthPt(text, fs, cat) + trackingPt * text.length;
  return Math.max(1, Math.ceil(width / Math.max(1, widthPt)));
}

/**
 * Height of the diagonal two-tone header (including the top bleed). It stays at
 * `bleedTop + 128` for typical content and grows when a long name, title or contact
 * list would otherwise spill out of the coloured block.
 */
export function diagonalHeaderHeight(m: DiagonalHeaderMetrics): number {
  const nameH = wrappedLines(m.name.toUpperCase(), m.nameFs, readableTracking(m.nameFs, 1), m.textWidthPt, m.fontCategory) * m.nameFs * 1.15;
  const titleLines = wrappedLines(m.title.toUpperCase(), m.baseFs, readableTracking(m.baseFs, 1.4), m.textWidthPt, m.fontCategory);
  const titleH = titleLines ? 4 + titleLines * m.baseFs * 1.25 : 0;

  const contactFs = m.baseFs - 1.8;
  let rows = 0;
  let used = 0;
  for (const value of m.contacts) {
    const w = Math.min(m.textWidthPt, contactFs + 3.5 + estimatePdfTextWidthPt(value, contactFs, m.fontCategory));
    if (rows === 0 || used + 11 + w > m.textWidthPt) {
      rows += Math.ceil(w / Math.max(1, m.textWidthPt));
      used = w;
    } else {
      used += 11 + w;
    }
  }
  const contactsH = rows ? 7 + rows * (contactFs * 1.3 + 2) : 0;

  const content = Math.max(nameH + titleH + contactsH, m.avatarPt);
  return m.bleedTop + Math.max(DIAGONAL_BASE_PT, Math.ceil(content + DIAGONAL_PADDING_PT));
}
