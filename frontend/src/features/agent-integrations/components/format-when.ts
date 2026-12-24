import { formatLocalizedDateTime, LOCALE_META, normalizeLocale } from '@/i18n/locales';
import { recentTime } from '../lib/recent-time';

/** "5 minutes ago" while it is recent, the date and time after that. */
export function formatWhen(iso: string, now: Date, locale: string): string {
  const recent = recentTime(iso, now);
  if (!recent) return formatLocalizedDateTime(iso, locale);
  const tag = LOCALE_META[normalizeLocale(locale)].intlTag;
  return new Intl.RelativeTimeFormat(tag, { numeric: 'auto' }).format(recent.value, recent.unit);
}
