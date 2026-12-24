export interface RecentTime {
  unit: 'minute' | 'hour' | 'day';
  /** Zero or negative, as `Intl.RelativeTimeFormat` takes it. */
  value: number;
}

const HOUR = 60;
const DAY = 24 * HOUR;

/** How long ago, for the last week; `null` when a date says it better. */
export function recentTime(iso: string, now: Date): RecentTime | null {
  const passed = Math.floor((now.getTime() - Date.parse(iso)) / 60_000);
  if (Number.isNaN(passed) || passed >= 7 * DAY) return null;
  // The server's clock can be a little ahead of this one.
  const minutes = Math.max(0, passed);
  if (minutes < HOUR) return { unit: 'minute', value: 0 - minutes };
  if (minutes < DAY) return { unit: 'hour', value: -Math.floor(minutes / HOUR) };
  return { unit: 'day', value: -Math.floor(minutes / DAY) };
}
