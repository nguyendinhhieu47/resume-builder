/**
 * @file date-range.ts
 * @description Reads the period of an entry out of a line.
 */

// Full ISO / DMY dates MUST precede shorter YYYY-MM / YYYY patterns
const DATE_TOKEN =
  '(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\\.?\\s+\\d{4}|\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}\\/\\d{1,2}\\/\\d{4}|\\d{1,2}\\/\\d{4}|\\d{4}-\\d{1,2}|\\d{4}\\.\\d{1,2}|Tháng\\s+\\d{1,2}\\/\\d{4}|\\d{4}年\\d{1,2}月?|\\d{4})';

const PRESENT_TOKEN =
  '(?:Present|Current|Now|Ongoing|Today|Hiện tại|Hiện nay|Nay|現在|至今|현재|재직중)';

const DATE_RANGE_RE = new RegExp(
  `(${DATE_TOKEN})\\s*(?:-|–|—|~|to|until|đến|tới|至|から)\\s*(${DATE_TOKEN}|${PRESENT_TOKEN})`,
  'i'
);

export function parseDateRange(text: string): {
  startDate: string;
  endDate: string | null;
  isCurrentRole: boolean;
  withoutDate: string;
} | null {
  const match = text.match(DATE_RANGE_RE);
  if (!match) return null;
  const startDate = match[1].trim();
  const rawEnd = match[2].trim();
  const isCurrentRole = new RegExp(`^${PRESENT_TOKEN}$`, 'i').test(rawEnd);
  const withoutDate = text
    .replace(match[0], '  ')
    .replace(/[()[\]]/g, ' ')
    .replace(/^[|\-–—·,\s]+|[|\-–—·,\s]+$/g, '')
    .replace(/\s{3,}/g, '  ')
    .trim();
  return {
    startDate,
    endDate: isCurrentRole ? null : rawEnd,
    isCurrentRole,
    withoutDate,
  };
}
