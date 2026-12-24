/**
 * The shapes as SVG paths in a 0-100 box. The lobed ones come from the polar curve
 * r = 1 + depth·cos(lobes·(θ − turn)), written as cubic segments.
 */

export const SHAPE_NAMES = ['circle', 'flower', 'cookie', 'clover', 'soft-burst', 'pill'] as const;

export type ShapeName = (typeof SHAPE_NAMES)[number];

type Point = [x: number, y: number];

const SEGMENTS_PER_LOBE = 8;

function lobedPath(lobes: number, depth: number, turn = 0): string {
  const count = lobes * SEGMENTS_PER_LOBE;
  const step = (2 * Math.PI) / count;

  /** The point at θ, moved `along` the curve's derivative: a Bézier control point. */
  const at = (theta: number, along = 0): Point => {
    const phase = lobes * (theta - turn);
    const r = 1 + depth * Math.cos(phase);
    const dr = -depth * lobes * Math.sin(phase);
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    return [r * cos + along * (dr * cos - r * sin), r * sin + along * (dr * sin + r * cos)];
  };

  const points: Point[] = [at(0)];
  for (let i = 0; i < count; i += 1) {
    const start = i * step;
    const end = start + step;
    points.push(at(start, step / 3), at(end, -step / 3), at(end));
  }

  // Scaled so the outermost point, control points included, touches the box.
  const extent = Math.max(...points.flat().map(Math.abs));
  const place = ([x, y]: Point) =>
    [x, y].map((value) => Number((50 + (value / extent) * 50).toFixed(2))).join(' ');

  const [first, ...rest] = points.map(place);
  const curves = rest.map((point, i) => (i % 3 === 0 ? `C${point}` : ` ${point}`)).join('');
  return `M${first}${curves}Z`;
}

const PATHS: Record<ShapeName, string> = {
  circle: lobedPath(4, 0),
  flower: lobedPath(8, 0.11),
  cookie: lobedPath(12, 0.055),
  clover: lobedPath(4, 0.22, Math.PI / 4),
  'soft-burst': lobedPath(10, 0.15),
  // Two half circles and the straight sides between them; no polar form needed.
  pill: 'M32 18L68 18C85.67 18 100 32.33 100 50C100 67.67 85.67 82 68 82L32 82C14.33 82 0 67.67 0 50C0 32.33 14.33 18 32 18Z',
};

export function shapePath(name: ShapeName): string {
  return PATHS[name];
}

/** Points on a path made of M, L, C and Z commands, many enough to measure it by. */
function trace(path: string): Point[] {
  const points: Point[] = [];
  let from: Point = [0, 0];
  for (const [, command, rest] of path.matchAll(/([MLC])([^MLCZ]*)/g)) {
    const n = rest.trim().split(/[\s,]+/).map(Number);
    if (command === 'M') {
      from = [n[0], n[1]];
      points.push(from);
      continue;
    }
    for (let i = 0; i < n.length; i += command === 'C' ? 6 : 2) {
      // A line is the Bézier whose control points sit on its ends.
      const [ax, ay, bx, by, x, y] =
        command === 'C' ? n.slice(i, i + 6) : [...from, n[i], n[i + 1], n[i], n[i + 1]];
      for (let step = 1; step <= 16; step += 1) {
        const t = step / 16;
        const u = 1 - t;
        const at = (p: number, a: number, b: number, q: number) =>
          u * u * u * p + 3 * u * u * t * a + 3 * u * t * t * b + t * t * t * q;
        points.push([at(from[0], ax, bx, x), at(from[1], ay, by, y)]);
      }
      from = [x, y];
    }
  }
  return points;
}

/**
 * The shape as a polygon of `count` points at equal angles from the top. Every shape then has
 * the same commands, which is what lets an SVG animation morph one into the next.
 */
export function shapeOutline(name: ShapeName, count: number): string {
  const turn = 2 * Math.PI;
  const polar = trace(PATHS[name])
    .map(([x, y]) => ({
      angle: (Math.atan2(y - 50, x - 50) + Math.PI / 2 + turn) % turn,
      radius: Math.hypot(x - 50, y - 50),
    }))
    .sort((a, b) => a.angle - b.angle);

  const points = Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * turn;
    const found = polar.findIndex((point) => point.angle >= angle);
    const next = found === -1 ? 0 : found;
    const a = polar[(next - 1 + polar.length) % polar.length];
    const b = polar[next];
    const gap = (b.angle - a.angle + turn) % turn;
    const share = gap ? ((angle - a.angle + turn) % turn) / gap : 0;
    const radius = a.radius + (b.radius - a.radius) * share;
    return [angle - Math.PI / 2, radius] as const;
  }).map(([angle, radius]) =>
    [Math.cos(angle), Math.sin(angle)]
      .map((unit) => Number(Math.min(100, Math.max(0, 50 + unit * radius)).toFixed(2)))
      .join(' '),
  );

  return `M${points.join('L')}Z`;
}
