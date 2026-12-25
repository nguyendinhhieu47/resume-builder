/**
 * @file japanese-rows.ts
 * @description The Japanese form of a CV (履歴書) has a row for the day a person came and one for the
 * day they left: "2016年4月 みなと商事 入社", "2019年3月 みなと商事 退社". The two are one entry.
 */

import { readDates } from './date-range.ts';

const CAME_RE = /\s*(?:入社|入職|入行|入学)$/;
const LEFT_RE = /\s*(?:退社|退職|退行|卒業|修了|中退)$/;
const STILL_RE = /^(?:現在に至る|至現在)$/;

function readRow(line: string, sign: RegExp): { date: string; name: string } | null {
  const text = line.trim();
  const dates = readDates(text);
  if (!dates || dates.isRange || !text.startsWith(dates.raw) || !sign.test(text)) return null;
  return { date: dates.startDate, name: dates.withoutDate.replace(sign, '').trim() };
}

export function joinJapaneseRows(lines: readonly string[]): string[] {
  const joined: string[] = [];
  for (let index = 0; index < lines.length; index++) {
    const came = readRow(lines[index], CAME_RE);
    const below = lines.slice(index + 1).findIndex((line) => line.trim());
    const next = below < 0 ? '' : lines[index + 1 + below].trim();
    const left = came && readRow(next, LEFT_RE);
    const isSame = left && (left.name === '' || left.name === '同社' || left.name === '同校' || left.name === came.name);
    const end = isSame ? left.date : came && STILL_RE.test(next) ? '現在' : null;
    if (came?.name && end) {
      joined.push(`${came.date}〜${end}  ${came.name}`);
      index += below + 1;
    } else {
      joined.push(lines[index]);
    }
  }
  return joined;
}

