/**
 * @file stop-report.ts
 * @description When the tour hears which of its stops the screen has.
 */

import type { TourStop } from './guide-flow';

/**
 * Takes what is seen in each frame and gives what is worth telling, or `null`. It is patient twice:
 * at first, until the list of sections has come up, and when nothing is seen at all. React hides
 * the page for a moment while a part of it loads, and that is not the end of the tour.
 */
export function createStopReport(patienceMs: number) {
  let last: string | null = null;
  let waitingSince: number | null = null;

  return (stops: readonly TourStop[], now: number): readonly TourStop[] | null => {
    const isWaiting = last === null ? !stops.includes('sections') : stops.length === 0;
    waitingSince = isWaiting ? (waitingSince ?? now) : null;
    if (waitingSince !== null && now - waitingSince < patienceMs) return null;

    const names = stops.join();
    if (names === last) return null;
    last = names;
    return stops;
  };
}
