/**
 * @file japanese-rows.ts
 * @description The Japanese form of a CV (履歴書) has a row for the day a person came and one for the
 * day they left: "2016年4月 みなと商事 入社", "2019年3月 みなと商事 退社". The two are one entry, and what stands
 * between them was done there.
 */

import { readDates } from './date-range.ts';
import { BULLET_PREFIX_RE } from './text-lines.ts';

const CAME_RE = /\s*(?:入社|入職|入行|入学)$/;
const LEFT_RE = /\s*(?:退社|退職|退行|卒業|修了|中退)$/;
/** "一身上の都合により退社" */
const REASON_RE = /(?:^|\s)(\S*(?:により|のため|につき))$/;
const STILL_RE = /^(?:現在に至る|至現在)$/;

interface Row {
  date: string;
  name: string;
  reason: string;
}

function readRow(line: string, sign: RegExp): Row | null {
  const text = line.trim();
  const dates = readDates(text);
  if (!dates || dates.isRange || !text.startsWith(dates.raw) || !sign.test(text)) return null;
  const rest = dates.withoutDate.replace(sign, '').trim();
  const reason = REASON_RE.exec(rest)?.[1] ?? '';
  return { date: dates.startDate, name: rest.slice(0, rest.length - reason.length).trim(), reason };
}

/** Where the entry that starts at `came` ends, and when. */
function findEnd(lines: readonly string[], from: number, came: Row): { index: number; date: string; reason: string } | null {
  for (let index = from; index < lines.length; index++) {
    const text = lines[index].trim();
    if (STILL_RE.test(text)) return { index, date: '現在', reason: '' };
    // Another entry starts before this one ends: which row belongs to which is not sure.
    if (readRow(text, CAME_RE) || readDates(text)?.isRange) return null;
    const left = readRow(text, LEFT_RE);
    if (left) return ['', '同社', '同校', came.name].includes(left.name) ? { index, ...left } : null;
  }
  return null;
}

export function joinJapaneseRows(lines: readonly string[]): string[] {
  const joined: string[] = [];
  for (let index = 0; index < lines.length; index++) {
    const came = readRow(lines[index], CAME_RE);
    const end = came?.name ? findEnd(lines, index + 1, came) : null;
    if (!came || !end) {
      joined.push(lines[index]);
      continue;
    }
    const between = lines.slice(index + 1, end.index).filter((line) => line.trim());
    // As bullets, so that none of them is taken for a name.
    const notes = [...between.map((line) => line.trim()), end.reason].filter(Boolean);
    joined.push(`${came.date}〜${end.date}  ${came.name}`, ...notes.map((note) => (BULLET_PREFIX_RE.test(note) ? note : `・${note}`)));
    index = end.index;
  }
  return joined;
}
