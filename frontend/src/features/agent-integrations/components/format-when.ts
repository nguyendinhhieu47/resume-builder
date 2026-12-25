import { formatLocalizedDateTime, LOCALE_META, normalizeLocale } from '@/i18n/locales';
import { relativeDate } from '@/lib/relative-date';

/** "5 minutes ago" while it is recent, the date and time after that. */
export function formatWhen(iso: string, now: Date, locale: string): string {
  const justNow = () =>
    new Intl.RelativeTimeFormat(LOCALE_META[normalizeLocale(locale)].intlTag, { numeric: 'auto' }).format(0, 'second');
  return relativeDate(iso, locale, now, formatLocalizedDateTime) ?? justNow();
}
