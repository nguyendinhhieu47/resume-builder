import { formatLocalizedDate, LOCALE_META, normalizeLocale } from '../../../i18n/locales.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Up to here hours are clearer, also past midnight: at 1:00, 23:00 is "2 hours ago". */
const MAX_HOURS = 12;
/** Older than this, the date says more than a number of days. */
const MAX_DAYS = 7;

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** "2 hours ago", "yesterday", then the date after a week; `null` means just now. */
export function relativeDate(value: string, locale: string, now: Date): string | null {
  const date = new Date(value);
  const elapsed = now.getTime() - date.getTime();
  if (Number.isNaN(elapsed)) return '';
  // Also a clock that is a little behind the server's.
  if (Math.abs(elapsed) < MINUTE) return null;

  const words = new Intl.RelativeTimeFormat(LOCALE_META[normalizeLocale(locale)].intlTag, { numeric: 'auto' });
  // Rounded: a day is 23 or 25 hours when the clocks change.
  const days = Math.round((startOfDay(now) - startOfDay(date)) / DAY);
  if (elapsed < 0 || days > MAX_DAYS) return formatLocalizedDate(date, locale);
  const text =
    days > 0 && elapsed >= MAX_HOURS * HOUR
      ? words.format(-days, 'day')
      : elapsed < HOUR
        ? words.format(-Math.floor(elapsed / MINUTE), 'minute')
        : words.format(-Math.floor(elapsed / HOUR), 'hour');
  // It stands inside a sentence, but some engines write "Hôm qua".
  return text.charAt(0).toLowerCase() + text.slice(1);
}
