import type { ContactKind } from './contact-items.ts';

/**
 * Contact icons as SVG path data (viewBox 0 0 24 24, drawn as 2-unit strokes, round caps).
 * Original line icons in the style of Lucide. They use only absolute M, L, C and Z commands:
 * the PDF engine's path parser mis-draws arcs, smooth-curve shorthands and compact decimals.
 */

const K = 0.5523;

function r(n: number): string {
  return String(Math.round(n * 100) / 100);
}

/** Circle as four cubic curves. */
function circle(cx: number, cy: number, rad: number): string {
  const k = rad * K;
  return [
    `M ${r(cx)} ${r(cy - rad)}`,
    `C ${r(cx + k)} ${r(cy - rad)} ${r(cx + rad)} ${r(cy - k)} ${r(cx + rad)} ${r(cy)}`,
    `C ${r(cx + rad)} ${r(cy + k)} ${r(cx + k)} ${r(cy + rad)} ${r(cx)} ${r(cy + rad)}`,
    `C ${r(cx - k)} ${r(cy + rad)} ${r(cx - rad)} ${r(cy + k)} ${r(cx - rad)} ${r(cy)}`,
    `C ${r(cx - rad)} ${r(cy - k)} ${r(cx - k)} ${r(cy - rad)} ${r(cx)} ${r(cy - rad)} Z`,
  ].join(' ');
}

/** Rectangle with rounded corners (cubic corners). */
function roundedRect(x: number, y: number, w: number, h: number, rad: number): string {
  const k = rad * K;
  const x2 = x + w;
  const y2 = y + h;
  return [
    `M ${r(x + rad)} ${r(y)} L ${r(x2 - rad)} ${r(y)}`,
    `C ${r(x2 - rad + k)} ${r(y)} ${r(x2)} ${r(y + rad - k)} ${r(x2)} ${r(y + rad)}`,
    `L ${r(x2)} ${r(y2 - rad)}`,
    `C ${r(x2)} ${r(y2 - rad + k)} ${r(x2 - rad + k)} ${r(y2)} ${r(x2 - rad)} ${r(y2)}`,
    `L ${r(x + rad)} ${r(y2)}`,
    `C ${r(x + rad - k)} ${r(y2)} ${r(x)} ${r(y2 - rad + k)} ${r(x)} ${r(y2 - rad)}`,
    `L ${r(x)} ${r(y + rad)}`,
    `C ${r(x)} ${r(y + rad - k)} ${r(x + rad - k)} ${r(y)} ${r(x + rad)} ${r(y)} Z`,
  ].join(' ');
}

export const CONTACT_ICON_PATHS: Record<ContactKind, string[]> = {
  phone: [
    'M 6.6 2.5 L 9.4 2.5 L 10.8 7 L 8.6 8.8 C 9.8 11.4 12.6 14.2 15.2 15.4 L 17 13.2 L 21.5 14.6 L 21.5 17.4 C 21.5 19 20.2 20.3 18.6 20.2 C 10.4 19.6 4.4 13.6 3.8 5.4 C 3.7 3.8 5 2.5 6.6 2.5 Z',
  ],
  email: [roundedRect(2, 4, 20, 16, 2), 'M 22 6 L 12 13 L 2 6'],
  dob: [roundedRect(3, 4, 18, 18, 2), 'M 16 2 L 16 6', 'M 8 2 L 8 6', 'M 3 10 L 21 10'],
  gender: [
    circle(12, 7, 4),
    'M 5 21 L 5 19 C 5 16.8 6.8 15 9 15 L 15 15 C 17.2 15 19 16.8 19 19 L 19 21',
  ],
  location: [
    'M 12 22 C 12 22 4.5 15.2 4.5 9.5 C 4.5 5.4 7.9 2 12 2 C 16.1 2 19.5 5.4 19.5 9.5 C 19.5 15.2 12 22 12 22 Z',
    circle(12, 9.5, 3),
  ],
  website: [
    circle(12, 12, 10),
    'M 2 12 L 22 12',
    'M 12 2 C 14.8 5 16 8.5 16 12 C 16 15.5 14.8 19 12 22 C 9.2 19 8 15.5 8 12 C 8 8.5 9.2 5 12 2 Z',
  ],
  linkedin: [
    'M 16 8 C 19.3 8 22 10.7 22 14 L 22 21 L 18 21 L 18 14 C 18 12.9 17.1 12 16 12 C 14.9 12 14 12.9 14 14 L 14 21 L 10 21 L 10 14 C 10 10.7 12.7 8 16 8 Z',
    'M 2 9 L 6 9 L 6 21 L 2 21 Z',
    circle(4, 4, 2),
  ],
  github: ['M 16 18 L 22 12 L 16 6', 'M 8 6 L 2 12 L 8 18'],
  profile: [
    'M 10 13 C 11.5 14.5 13.8 14.6 15.4 13.1 L 18.4 10.1 C 20 8.5 20 6 18.4 4.5 C 16.9 2.9 14.4 2.9 12.8 4.5 L 11.1 6.2',
    'M 14 11 C 12.5 9.5 10.2 9.4 8.6 10.9 L 5.6 13.9 C 4 15.5 4 18 5.6 19.5 C 7.1 21.1 9.6 21.1 11.2 19.5 L 12.9 17.8',
  ],
};
