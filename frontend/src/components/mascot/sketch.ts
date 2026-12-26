/**
 * The mascot: a stick figure with a gerbera for a head, and horns. Drawn with a marker, its
 * colours a little beside the lines. The shapes and seeds are those of the approved drawing in
 * docs/superpowers/specs/assets/2026-12-26-mascot-boxes-mockup.html.
 */

import { seededRandom, smoothPath, type Point } from './pen.ts';

/** A colour of the drawing: `--ezcv-doodle-<tone>` in tokens.css. */
export type Tone =
  | 'paper'
  | 'ink'
  | 'petal'
  | 'horn'
  | 'disc'
  | 'leaf'
  | 'blush'
  | 'mouth'
  | 'tear'
  | 'board'
  | 'go'
  | 'soft'
  | 'dont'
  | 'do';

export interface Stroke {
  d: string;
  fill?: Tone;
  stroke?: Tone;
  width?: number;
}

export type Pose = 'wave' | 'point' | 'sad';
export type Frame = 0 | 1 | 2;

type Mood = 'happy' | 'talk' | 'sad';

export const POSE_VIEW_BOX: Record<Pose, string> = {
  wave: '24 0 152 222',
  point: '24 0 152 222',
  sad: '36 0 190 138',
};

const SEED = 11;
const PEN = 5.4;
const THIN = 3.2;
const PETALS = 11;

export function sketchPose(pose: Pose, frame: Frame): Stroke[] {
  const steady = seededRandom(SEED);
  // What differs from frame to frame, so that the lines "boil".
  const boil = seededRandom(SEED * 31 + frame * 977);
  const shake = (amount: number) => ((steady() - 0.5) * 2 + (boil() - 0.5) * 0.8) * amount;
  const shaken = (points: readonly Point[], amount: number) =>
    points.map(([x, y]): Point => [x + shake(amount), y + shake(amount)]);

  const strokes: Stroke[] = [];

  const line = (points: readonly Point[], { tone = 'ink' as Tone, width = PEN, amount = 1.3 } = {}) =>
    void strokes.push({ d: smoothPath(shaken(points, amount)), stroke: tone, width });

  /** White paper, the colour beside it, then the outline with open ends. */
  const shape = (points: readonly Point[], tone: Tone, hasOutline = true) => {
    const p = shaken(points, 1.2);
    strokes.push({ d: smoothPath(p, true), fill: 'paper' });
    strokes.push({ d: smoothPath(p.map(([x, y]): Point => [x + 4, y + 3.5]), true), fill: tone });
    if (!hasOutline) return;
    const [[x0, y0], [x1, y1]] = points;
    line([...points, points[0], [x0 * 0.6 + x1 * 0.4, y0 * 0.6 + y1 * 0.4]]);
  };

  const petalsAround = (x: number, y: number) => {
    const at = (radius: number, angle: number): Point => [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
    const half = Math.PI / PETALS;
    const petals = Array.from({ length: PETALS }, (_, i) => {
      const angle = -1.45 + i * half * 2;
      const length = 26 + shake(3.5);
      return [
        at(27, angle - half * 0.55),
        at(30 + length * 0.55, angle - half * 0.95),
        at(30 + length, angle - half * 0.3),
        at(30 + length, angle + half * 0.35),
        at(30 + length * 0.5, angle + half * 0.95),
        at(27, angle + half * 0.5),
      ];
    });
    petals.forEach((petal) => shape(petal, 'petal', false));
    // All of them in one go, without lifting the pen.
    line([...petals.flat(), petals[0][0], petals[0][1]], { amount: 0.9 });
  };

  const horns = (x: number, y: number) => {
    const horn: Point[] = [[-27, -13], [-41, -23], [-49, -39], [-45, -66], [-37, -50], [-26, -38], [-9, -31]];
    for (const side of [-1, 1]) {
      shape(horn.map(([hx, hy]): Point => [x + side * hx, y + hy]), 'horn');
      line([[x - side * 43, y - 33], [x - side * 31, y - 42]], { width: 3, amount: 0.8 });
    }
  };

  const eye = (x: number, y: number, radius: number) => {
    const [cx, cy, tall] = [x + shake(0.5), y + shake(0.6), radius * 1.25];
    const arc = (dx: number) => `a${radius} ${tall} 0 1 0 ${dx} 0`;
    strokes.push({ d: `M${(cx - radius).toFixed(1)} ${cy.toFixed(1)}${arc(2 * radius)}${arc(-2 * radius)}Z`, fill: 'ink' });
  };

  const face = (x: number, y: number, mood: Mood) => {
    eye(x - 11, y - 2, 3.5);
    eye(x + 12, y - 2, 3.9);
    for (const side of [-1, 1]) {
      for (const dx of [0, 5]) {
        const from = x + side * 21 + dx;
        line([[from - 4, y + 11], [from - 1, y + 5]], { tone: 'blush', width: THIN * 0.8, amount: 0.5 });
      }
    }
    if (mood === 'happy') {
      line([[x - 8, y + 9], [x - 2, y + 14.5], [x + 5, y + 13], [x + 9, y + 7]], { width: THIN, amount: 0.6 });
    }
    if (mood === 'talk') {
      const mouth = shaken([[x - 7, y + 7], [x + 8, y + 6], [x + 5, y + 16], [x - 2, y + 18]], 0.6);
      strokes.push({ d: smoothPath(mouth, true), fill: 'mouth', stroke: 'ink', width: THIN });
    }
    if (mood === 'sad') {
      const mouth: Point[] = [[x - 7, y + 14], [x - 3, y + 9.5], [x + 1, y + 13], [x + 4, y + 9.5], [x + 8, y + 13]];
      line(mouth, { width: THIN, amount: 0.5 });
      line([[x - 18, y - 9], [x - 8, y - 14]], { width: THIN, amount: 0.6 });
      line([[x + 8, y - 14], [x + 19, y - 9]], { width: THIN, amount: 0.6 });
      const tear = shaken([[x + 17, y + 5], [x + 21, y + 14], [x + 17, y + 18], [x + 13, y + 14]], 0.5);
      strokes.push({ d: smoothPath(tear, true), fill: 'tear', stroke: 'ink', width: THIN * 0.7 });
    }
  };

  const head = (x: number, y: number, mood: Mood) => {
    petalsAround(x, y);
    horns(x, y);
    const disc = Array.from({ length: 12 }, (_, i): Point => {
      const angle = -1.9 + (i / 12) * 2 * Math.PI;
      return [x + 32 * Math.cos(angle), y + 31 * Math.sin(angle)];
    });
    shape(disc, 'disc');
    face(x, y, mood);
  };

  const body = () => {
    line([[100, 179], [92, 197], [86, 215], [75, 214]]);
    line([[100, 179], [107, 198.8], [113, 216], [124, 215]]);
    line([[101, 116], [98, 140], [102, 160], [100, 180]]);
    shape([[101, 176], [110, 162], [127, 160], [120, 174]], 'leaf');
  };

  if (pose === 'wave') {
    const hand = 128 + frame * 2;
    body();
    line([[99, 150], [82, 153], [70, 170]]);
    line([[100, 150], [128, 151], [150, hand]]);
    for (const spread of [-0.6, 0, 0.6]) {
      const tip: Point = [150 + 9 * Math.cos(spread - 1), hand + 9 * Math.sin(spread - 1)];
      line([[150, hand], tip], { width: PEN * 0.75, amount: 0.7 });
    }
    head(100, 78, 'happy');
  } else if (pose === 'point') {
    body();
    line([[99, 150], [77, 154], [80, 170], [97, 172]]);
    line([[100, 150], [128, 152], [156, 136]]);
    line([[156, 136], [168, 131]], { width: PEN * 0.8, amount: 0.6 });
    head(100, 78, 'talk');
  } else {
    // Hanging over the upper edge of a board.
    line([[130, 118], [92, 108], [48, 132]]);
    line([[130, 118], [168, 108], [212, 132]]);
    head(130, 74, 'sad');
  }
  return strokes;
}
