/**
 * Colour helpers shared by the template spec registries. Pure module, no imports at runtime.
 */

import type { TemplateColors } from './template-specs.ts';

const HEX6_RE = /^#[0-9a-fA-F]{6}$/;

function parseHexRgb(hex: string): [number, number, number] {
  const normalized = HEX6_RE.test(hex) ? hex.slice(1) : '111827';
  return [
    parseInt(normalized.slice(0, 2), 16),
    parseInt(normalized.slice(2, 4), 16),
    parseInt(normalized.slice(4, 6), 16),
  ];
}

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
}

/** Smoothly mixes two 6-digit hex colors (`weightA` in [0, 1]). */
export function mixHex(hexA: string, hexB: string, weightA: number): string {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const w = Math.max(0, Math.min(1, weightA));
  return `#${toHexByte(r1 * w + r2 * (1 - w))}${toHexByte(g1 * w + g2 * (1 - w))}${toHexByte(b1 * w + b2 * (1 - w))}`;
}

/** Returns true when `hex` has high relative luminance so dark ink reads best on it. */
export function isLightHex(hex: string): boolean {
  const [r, g, b] = parseHexRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62;
}

/** Largest difference between two colours in one of red, green and blue (0 to 255). */
export function channelDistance(hexA: string, hexB: string): number {
  const b = parseHexRgb(hexB);
  return Math.max(...parseHexRgb(hexA).map((channel, index) => Math.abs(channel - b[index])));
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two 6-digit hex colours (1 to 21). */
export function contrastRatio(hexA: string, hexB: string): number {
  const [hi, lo] = [relativeLuminance(hexA), relativeLuminance(hexB)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** `fg` itself when it reads on `bg`; otherwise `fg` mixed toward black or white until it does. */
export function ensureContrast(fg: string, bg: string, minRatio = 3): string {
  if (contrastRatio(fg, bg) >= minRatio) return fg;
  const target = isLightHex(bg) ? '#09090b' : '#ffffff';
  for (let step = 1; step <= 10; step++) {
    const mixed = mixHex(fg, target, 1 - step / 10);
    if (contrastRatio(mixed, bg) >= minRatio) return mixed;
  }
  return target;
}

/** White or near-black, whichever contrasts more with `bg`; pure black on the few middle tones where neither reaches 4.5:1. */
export function bestInk(bg: string): string {
  const [onWhite, onDark] = [contrastRatio('#ffffff', bg), contrastRatio('#09090b', bg)];
  if (Math.max(onWhite, onDark) < 4.5) return '#000000';
  return onWhite >= onDark ? '#ffffff' : '#09090b';
}

/** Heading ink on a band: dark on light bands, white on others, unless that stays under 3:1. */
export function headingInkOn(band: string, darkInk: string): string {
  const usual = isLightHex(band) ? darkInk : '#ffffff';
  return contrastRatio(usual, band) >= 3 ? usual : bestInk(band);
}

/** The first of `inks` that small text can use on `bg` (4.5:1), otherwise white or near-black. */
export function readableInk(bg: string, ...inks: string[]): string {
  return inks.find((ink) => contrastRatio(ink, bg) >= 4.5) ?? bestInk(bg);
}

/**
 * The shade of `ink` nearest to it that reaches `minRatio` on `bg`: `ink` itself where it does,
 * otherwise darker or lighter in the same hue, whichever gets there first.
 */
export function readableShade(ink: string, bg: string, minRatio: number): string {
  for (let step = 0; step <= 100; step++) {
    const shades = ['#000000', '#ffffff'].map((end) => mixHex(ink, end, 1 - step / 100));
    const [best] = shades.sort((a, b) => contrastRatio(b, bg) - contrastRatio(a, bg));
    if (contrastRatio(best, bg) >= minRatio) return best;
  }
  return bestInk(bg);
}

const LIGHT_PAPER_BASE = {
  pageBg: '#ffffff',
  bodyInk: '#111827',
  subInk: '#4b5563',
  contactInk: '#374151',
  chromeInk: '#6b7280',
  chromeRule: '#e5e7eb',
};

export function lightColors(
  accent: string,
  overrides: Partial<TemplateColors> = {}
): TemplateColors {
  return {
    ...LIGHT_PAPER_BASE,
    nameInk: accent,
    accent,
    accentSoft: mixHex(accent, '#ffffff', 0.12),
    rule: mixHex(accent, '#ffffff', 0.35),
    ...overrides,
  };
}
