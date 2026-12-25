/**
 * @file date-range.ts
 * @description Reads the period of an entry out of a line, and tells where in the line it stands.
 */

export interface Period {
  startDate: string;
  /** `null` while it goes on. */
  endDate: string | null;
  isCurrentRole: boolean;
}

export interface DatedLine extends Period {
  /** The dates as they were written. */
  raw: string;
  /** The line without its dates. */
  withoutDate: string;
  /** Whether it has two ends. One date alone is a weaker sign of an entry. */
  isRange: boolean;
  /** Whether the dates stand at an end of the line, or apart from the text around them. */
  isApart: boolean;
}

const YEAR = '(?:19|20)\\d{2}';
const MONTH = '(?:0?[1-9]|1[0-2])';
/** In full: "Marketing 2014" is no March. */
const EN_MONTH = '(?<!\\p{L})(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?';
const VI_MONTH = '(?<!\\p{L})(?:tháng|thg\\.?|T)\\s*';

/** Whole dates stand before shorter ones, which would take a part of them. */
const DATE_TOKEN = `(?<![\\d/.])(?:${[
  `${EN_MONTH},?\\s+${YEAR}`,
  `(?:Spring|Summer|Autumn|Fall|Winter)\\s+${YEAR}`,
  `${YEAR}-\\d{1,2}-\\d{1,2}`,
  `\\d{1,2}[/.]\\d{1,2}[/.]${YEAR}`,
  `(?:${VI_MONTH})?${MONTH}\\s?[/.]\\s?${YEAR}`,
  `${MONTH}-${YEAR}`,
  `${VI_MONTH}${MONTH}(?:\\s*[-/,]\\s*|\\s+năm\\s+|\\s+)${YEAR}`,
  `năm\\s+${YEAR}`,
  `${YEAR}[-/]${MONTH}(?!\\d)`,
  `${YEAR}\\.\\s?${MONTH}(?!\\d)\\.?`,
  `(?:${YEAR}|(?:昭和|平成|令和)(?:\\d{1,2}|元))\\s?年(?:\\s?\\d{1,2}\\s?月(?:\\s?\\d{1,2}\\s?日)?)?`,
  `${YEAR}\\s?년(?:\\s?\\d{1,2}\\s?월(?:\\s?\\d{1,2}\\s?일)?)?`,
  YEAR,
].join('|')})(?!\\d)`;

const PRESENT_TOKEN =
  '(?:(?:(?:till|until)\\s+)?(?:Present|Current|Now|Ongoing|Today)(?![a-z])|To date|(?:thời điểm\\s+)?hiện tại|hiện nay|hiện giờ|bây giờ|nay(?!\\p{L})|現在|现在|至今|今|目前|迄今|在職中|在职|현재|재직\\s?중)';

const JOINT = '\\s*(?:[-–—−~〜～→]|to|till|until|through|đến(?:\\s+hết)?|tới|至|到|から|부터)\\s*';
const FROM = '(?:(?:từ|from|since)\\s+)?';

const RANGE_RE = new RegExp(`${FROM}(${DATE_TOKEN})${JOINT}(${DATE_TOKEN}|${PRESENT_TOKEN})(?:\\s?(?:まで|까지))?`, 'iu');
/** "2019年3月〜", "03/2019 -", "since 2019": it goes on. */
const OPEN_RE = new RegExp(
  `(${DATE_TOKEN})(?:\\s*[~〜～]|\\s?(?:から|부터)|\\s*[-–—−](?=\\s*(?:[)\\]）]|$)))|(?<!\\p{L})(?:từ|from|since)\\s+(${DATE_TOKEN})(?=\\s*(?:[)\\]）]|$))`,
  'iu'
);
const SINGLE_RE = new RegExp(`(${DATE_TOKEN})`, 'iu');
const PRESENT_RE = new RegExp(`^${PRESENT_TOKEN}$`, 'iu');
const ENDS_OPEN_RE = new RegExp(`^[(\\[（]?\\s*${FROM}(${DATE_TOKEN})\\s*(?:[-–—−~〜～]|to|đến|tới)$`, 'iu');
const CONTINUES_RE = new RegExp(`^(?:[-–—−~〜～]|to\\s|đến\\s|tới\\s)?\\s*(?:${DATE_TOKEN}|${PRESENT_TOKEN})\\s*[)\\]）]?$`, 'iu');

/** "(5 years 10 months)", which some tools print behind the dates. */
const DURATION_RE =
  /^[\s(（·•,|-]*(?:\d+\s*\+?\s*(?:years?|yrs?|months?|mos?|năm|tháng|年間?|[ヶかカケ]月間?|个月|個月|年|개월|년)\s*)+[\s)）]*$/iu;

/** The name of the field, which says nothing more than the dates. */
const LABEL_RE = /^(?:thời gian(?: làm việc| học| công tác)?|niên khóa|giai đoạn|time|period|dates?|duration|期間|在籍期間|时间|時間|기간|근무기간)$/iu;

/** What stands between the dates and the text next to them. */
const APART_BEFORE = /(?:^|\s{2,}|\t|[|,;:：·•(\[（/]|[-–—])\s*$/u;
const APART_AFTER = /^\s*(?:$|\s{2,}|\t|[|,;:：·•)\]）/]|[-–—])/u;

function withoutMatch(text: string, before: string, after: string): string {
  const opens = /[(\[（]\s*$/.test(before) && /^\s*[)\]）]/.test(after);
  const head = opens ? before.replace(/[(\[（]\s*$/, '') : before;
  const tail = opens ? after.replace(/^\s*[)\]）]/, '') : after;
  const rest = `${head}  ${tail}`
    .replace(/\s*([|·•])\s*(?=[|·•])/g, ' ')
    .replace(/([(\[（])[\s,;|·-]+/g, '$1')
    .replace(/^[|\-–—·•,;:：\s]+|[|\-–—·•,;:：\s]+$/g, '')
    .replace(/\s{3,}/g, '  ')
    .trim();
  return LABEL_RE.test(rest) ? '' : rest;
}

const withoutYearWord = (date: string) => date.trim().replace(/^năm\s+/i, '');

/** The dates of a line, or `null` when it has none. A range is taken before a single date. */
export function readDates(text: string): DatedLine | null {
  const range = RANGE_RE.exec(text);
  const open = range ? null : OPEN_RE.exec(text);
  const match = range ?? open ?? SINGLE_RE.exec(text);
  if (!match) return null;
  const before = text.slice(0, match.index);
  const after = text.slice(match.index + match[0].length);
  const startDate = withoutYearWord(match[1] ?? match[2]);
  const rawEnd = range ? withoutYearWord(match[2]) : null;
  const isCurrentRole = Boolean(open) || (rawEnd !== null && PRESENT_RE.test(rawEnd));
  return {
    startDate,
    endDate: isCurrentRole ? null : (rawEnd ?? startDate),
    isCurrentRole,
    raw: match[0].trim(),
    withoutDate: withoutMatch(text, before, after),
    isRange: Boolean(range ?? open),
    isApart: APART_BEFORE.test(before) && APART_AFTER.test(after) || before.trim() === '' || after.trim() === '',
  };
}

export const isDuration = (text: string): boolean => DURATION_RE.test(text);

/** Whether the line says when, and nothing else but how long. */
export function isDateLine(text: string): boolean {
  const dates = readDates(text);
  return dates !== null && (dates.withoutDate === '' || isDuration(dates.withoutDate));
}

/** Joins a period that a narrow column broke: "03/2019 -" and "Hiện tại" below it. */
export function joinBrokenPeriods(lines: readonly string[]): string[] {
  const joined: string[] = [];
  for (const line of lines) {
    const previous = joined.at(-1)?.trim() ?? '';
    const text = line.trim();
    if (ENDS_OPEN_RE.test(previous) && CONTINUES_RE.test(text)) joined[joined.length - 1] = `${previous} ${text}`;
    else joined.push(line);
  }
  return joined;
}
