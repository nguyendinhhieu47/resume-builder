/** Where each step of a discrete slider lies, as fractions of the track from 0 to 1. */
export function tickFractions(minValue: number, maxValue: number, step: number): number[] {
  const range = maxValue - minValue;
  if (!(range > 0 && step > 0)) return [];
  // The margin keeps a last step such as 0.3 / 0.1 from being lost to rounding.
  const count = Math.floor(range / step + 1e-9);
  return Array.from({ length: count + 1 }, (_, index) => Math.min(1, (index * step) / range));
}
