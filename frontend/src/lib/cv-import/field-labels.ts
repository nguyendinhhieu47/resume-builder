/**
 * @file field-labels.ts
 * @description The names of fields that some write before the value: "Công ty: Sao Mai". The field
 * says them, so they are not part of the text.
 */

import type { JobKind, SchoolKind } from './line-kind.ts';
import { detectHeading, OWN_LABELS } from './section-headings.ts';

export type Labels<Kind extends string> = readonly (readonly [RegExp, Kind | 'place'])[];

const label = (words: string) => new RegExp(`^(?:${words})\\s*[:：]\\s*`, 'iu');

export const JOB_LABELS: Labels<JobKind> = [
  [label('công ty|tên công ty|đơn vị|nơi làm việc|tổ chức|company|employer|organi[sz]ation|会社名?|勤務先|公司|單位|单位|회사명?'), 'company'],
  [label('vị trí|vị trí công việc|chức vụ|chức danh|vai trò|position|job title|title|role|役職|職種|职位|職位|职务|職務|직책|직위'), 'position'],
  [label('địa điểm|địa chỉ|location|勤務地|地点|地點|근무지'), 'place'],
];
export const SCHOOL_LABELS: Labels<SchoolKind> = [
  [label('trường|tên trường|cơ sở đào tạo|school|university|institution|学校名?|學校|学校|학교명?'), 'school'],
  [label('bằng cấp|bằng|trình độ|degree|学位|學位|학위'), 'degree'],
  [label('địa điểm|location'), 'place'],
];

export const FIELD_LABEL_RE = label('chuyên ngành|ngành|ngành học|major|field of study|専攻|专业|專業|전공');

const OWN_TECH_LABELS = [...new Set(OWN_LABELS.map(({ technologies }) => technologies.replace(/[:：]$/, '')))]
  .map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('|');
/** The tools of a project, with the words of EzCV and of others. */
export const TECH_LABEL_RE = new RegExp(
  `^(?:${OWN_TECH_LABELS}|Tech Stack|Technologies|Tech|Stack|Tools|Công nghệ|Công cụ[^:：]*)\\s*[:：]\\s*(.+)$`,
  'i'
);

/** What the columns of a table of jobs or schools are called. */
const COLUMN_NAMES = [
  'stt|thời gian(?: làm việc| học)?|từ|đến|năm|(?:tên )?công ty|đơn vị(?: công tác)?|nơi làm việc|cơ quan|tổ chức|vị trí(?: công việc)?|chức vụ|chức danh|vai trò|(?:mô tả )?công việc|mô tả|nhiệm vụ(?: chính)?|trách nhiệm|địa điểm|(?:tên )?trường|cơ sở đào tạo|(?:chuyên )?ngành(?: học)?|bằng cấp|trình độ|xếp loại|ghi chú',
  'no|periods?|dates?|time|duration|from|to|years?|company|employer|organi[sz]ation|(?:job )?title|position|role|(?:job )?description|responsibilities|duties|location|school|university|institution|degree|major|field of study|grade|gpa',
  '期間|年月|会社名?|勤務先|役職|職種|職務内容|業務内容|学校名?|学部|学位|専攻|(?:起止)?时间|(?:起止)?時間|公司(?:名称|名稱)?|单位|單位|职位|職位|职务|職務|工作内容|工作內容|学校名称|專業|专业|学历|學歷|學校|學位',
  '기간|회사명?|근무처|직책|직위|직무|담당 ?업무|업무 ?내용|학교명?|전공|학위',
].join('|');
const COLUMN_NAME_RE = new RegExp(`^(?:${COLUMN_NAMES})[.:：]?$`, 'iu');
const TABLE_HEADER_RE = new RegExp(`^[\\s|]*(?:(?:${COLUMN_NAMES})[.:：]?(?:[\\s|,/·–-]+|$)){3,}$`, 'iu');

/** "Thời gian | Công ty | Vị trí": three or more names of columns, and nothing else. */
export const isTableHeader = (line: string): boolean => line.length <= 160 && TABLE_HEADER_RE.test(line.replace(/\*\*/g, ''));

/** A header whose cells are a line each, as Word files have them, becomes one line. */
export function joinHeaderCells(lines: readonly string[]): string[] {
  const joined: string[] = [];
  for (let at = 0; at < lines.length; ) {
    let end = at;
    if (!detectHeading(lines[at])) while (end < lines.length && COLUMN_NAME_RE.test(lines[end].trim())) end++;
    const isHeader = end - at >= 3;
    joined.push(isHeader ? lines.slice(at, end).join('  ') : lines[at]);
    at = isHeader ? end : at + 1;
  }
  return joined;
}

/** The value alone, where a known name stands before it. */
export function withoutFieldLabel(line: string): string {
  const tech = TECH_LABEL_RE.exec(line);
  if (tech) return tech[1];
  const pattern = [...JOB_LABELS, ...SCHOOL_LABELS].map(([label]) => label).concat(FIELD_LABEL_RE).find((label) => label.test(line));
  return pattern ? line.replace(pattern, '') : line;
}
