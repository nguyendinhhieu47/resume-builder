/**
 * Formats an article's YYYY-MM-DD date for the reader's locale. Pinned to UTC so the
 * server and the browser print the same day whatever their own time zones are.
 */
export function formatArticleDate(isoDate: string, locale: string = 'en'): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${isoDate}T00:00:00Z`)
  );
}
