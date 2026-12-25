/**
 * @file field-labels.ts
 * @description The names of fields that some write before the value: "Công ty: Sao Mai". The field
 * says them, so they are not part of the text.
 */

import type { JobKind, SchoolKind } from './line-kind.ts';
import { OWN_LABELS } from './section-headings.ts';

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

/** The value alone, where a known name stands before it. */
export function withoutFieldLabel(line: string): string {
  const tech = TECH_LABEL_RE.exec(line);
  if (tech) return tech[1];
  const pattern = [...JOB_LABELS, ...SCHOOL_LABELS].map(([label]) => label).concat(FIELD_LABEL_RE).find((label) => label.test(line));
  return pattern ? line.replace(pattern, '') : line;
}
