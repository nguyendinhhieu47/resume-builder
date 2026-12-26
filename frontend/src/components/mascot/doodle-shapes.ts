/** The outlines of what the mascot says and points at: drawn by hand, for any size. */

import { seededRandom, smoothPath, type Point } from './pen.ts';

export interface BoxOutlineOptions {
  /** Another seed, another hand. */
  seed: number;
  /** The width of the line it is drawn with. */
  stroke: number;
  /** The side the speaker is on. */
  tail?: 'left' | 'bottom';
}

const TAIL_WIDTH = 24;
/** From the lower or left end of its side to where the tail begins. */
const TAIL_OFFSET = { left: 58, bottom: 38 };

export function boxOutline(width: number, height: number, { seed, stroke, tail }: BoxOutlineOptions): string {
  if (width <= 0 || height <= 0) return '';
  const random = seededRandom(seed);
  const shake = Math.min(2.6, height / 26 + 0.7);
  const corner = Math.min(16, height * 0.3);
  // The line itself must not reach out further on a small box.
  const inset = Math.min(1, stroke / 6);
  const wobble = (value: number) => value + (random() - 0.5) * 2 * shake;

  const edge = (x0: number, y0: number, x1: number, y1: number): Point[] => {
    const parts = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 95));
    return Array.from({ length: parts + 1 }, (_, i) => [
      wobble(x0 + ((x1 - x0) * i) / parts),
      wobble(y0 + ((y1 - y0) * i) / parts),
    ]);
  };

  const [right, bottom] = [width - inset, height - inset];
  const leftSide = (): Point[] => {
    if (tail !== 'left') return edge(inset, bottom - corner, inset, corner);
    const from = height >= 110 ? height - TAIL_OFFSET.left : (height + TAIL_WIDTH) / 2;
    return [
      ...edge(inset, bottom - corner, inset, from),
      [-21, from - 8],
      ...edge(inset, from - TAIL_WIDTH, inset, corner),
    ];
  };
  const bottomSide = (): Point[] => {
    if (tail !== 'bottom') return edge(right - corner, bottom, corner, bottom);
    const to = TAIL_OFFSET.bottom;
    return [
      ...edge(right - corner, bottom, to + TAIL_WIDTH, bottom),
      [to + 4, height + 20],
      ...edge(to, bottom, corner, bottom),
    ];
  };

  return smoothPath(
    [
      ...edge(corner, inset, right - corner, inset),
      ...edge(right, corner, right, bottom - corner),
      ...bottomSide(),
      ...leftSide(),
    ],
    true,
  );
}

/** Once around and a little further, as with a marker on paper. */
export function ringOutline(width: number, height: number): string {
  if (width <= 0 || height <= 0) return '';
  const random = seededRandom(7);
  const wobble = (amount: number) => (random() - 0.5) * 2 * amount;
  // An oval cuts off the corners of its box; of a large one that would be a lot of text.
  const isLarge = Math.min(width, height) > 160;
  const bulge = (value: number) => (isLarge ? Math.sign(value) * Math.abs(value) ** 0.45 : value);
  const points = Array.from({ length: 15 }, (_, i): Point => {
    const angle = -2 + (i / 12) * 2 * Math.PI;
    return [
      width / 2 + (width / 2 - 6) * bulge(Math.cos(angle)) + wobble(2.5),
      height / 2 + (height / 2 - 6) * bulge(Math.sin(angle)) + wobble(2),
    ];
  });
  return smoothPath(points);
}
