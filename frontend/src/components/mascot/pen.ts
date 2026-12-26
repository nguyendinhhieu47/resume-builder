/** A hand that shakes: the lines of the mascot and of its boxes. */

export type Point = readonly [x: number, y: number];

/** The same numbers for the same seed, so that a drawing never changes by itself. */
export function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = ((state | 0) + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const short = (value: number) => value.toFixed(1);

/** A curve through all points. */
export function smoothPath(points: readonly Point[], isClosed = false): string {
  const count = points.length;
  const at = (index: number) =>
    isClosed ? points[(index + count) % count] : points[Math.max(0, Math.min(count - 1, index))];

  let d = `M${short(points[0][0])} ${short(points[0][1])}`;
  for (let i = 0; i < count - (isClosed ? 0 : 1); i++) {
    const [before, from, to, after] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const [x1, y1] = [from[0] + (to[0] - before[0]) / 6, from[1] + (to[1] - before[1]) / 6];
    const [x2, y2] = [to[0] - (after[0] - from[0]) / 6, to[1] - (after[1] - from[1]) / 6];
    d += `C${[x1, y1, x2, y2, to[0], to[1]].map(short).join(' ')}`;
  }
  return isClosed ? `${d}Z` : d;
}
