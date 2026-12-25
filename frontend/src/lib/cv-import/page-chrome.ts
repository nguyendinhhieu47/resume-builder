/**
 * @file page-chrome.ts
 * @description Page numbers and what stands beside them in the margins of a page. In a text only a
 * line that holds nothing but the number is one: "Nha Trang 2" and "landing page 3 of 4" are the CV.
 */

const TOTAL = '(?:\\s*(?:/|of|trên|của)\\s*\\d{1,2})?';
/** Two digits: "Trang 404" is no page of a CV. The last ones are those that EzCV prints. */
const WITH_WORD = `(?:(?:page|trang)\\s*\\d{1,2}${TOTAL}|第\\s*\\d{1,2}\\s*[页頁](?:\\s*/?\\s*共\\s*\\d{1,2}\\s*[页頁])?|\\d{1,2}\\s*/\\s*\\d{1,2}\\s*(?:ページ|페이지|页|頁))`;
const AROUND = '[\\s|·•–—-]*';
const SIGN = '\\s*[|·•,–—-]\\s*';

const NUMBER_RE = new RegExp(`^${AROUND}${WITH_WORD}${AROUND}$`, 'iu');
const FRACTION_RE = /^[\s|·•–—-]*([1-9])\s*\/\s*([1-9])[\s|·•–—-]*$/;
const NUMBER_BEHIND_RE = new RegExp(`^(.*?\\S)(?:${SIGN}|\\s{2,})(?:${WITH_WORD})$`, 'iu');
const NUMBER_BEFORE_RE = new RegExp(`^(?:${WITH_WORD})(?:${SIGN}|\\s{2,})(\\S.*)$`, 'iu');
/** Words for the document itself, some from older PDFs of EzCV. */
const TITLE_RE = /^(.*?)(?:^|\s*[|·•–—-]\s*)(?:confidential resume|hồ sơ bảo mật|curriculum vitae|harvard ats standard)$/iu;

/** Whether the line is a page number and nothing else. */
export function isPageNumberLine(line: string): boolean {
  const fraction = FRACTION_RE.exec(line);
  return NUMBER_RE.test(line) || (fraction !== null && Number(fraction[1]) <= Number(fraction[2]));
}

/** What stands beside the page number or the title in a margin, `null` when the line has neither. */
export function readMargin(line: string): string | null {
  const text = line.trim();
  if (isPageNumberLine(text) || /^[\s–—-]*\d{1,2}[\s–—-]*$/.test(text)) return '';
  const beside = (NUMBER_BEHIND_RE.exec(text) ?? NUMBER_BEFORE_RE.exec(text))?.[1];
  return TITLE_RE.exec(beside ?? text)?.[1] ?? beside ?? null;
}
