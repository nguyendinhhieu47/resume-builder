/**
 * @file parse-entries.ts
 * @description Sections whose entries have a period: jobs, volunteering and schools.
 */

import type { EducationEntry, ExperienceEntry, VolunteerEntry } from '../../contracts/cv.contract.ts';
import { readNames, type EntryName, type Labels, type NameReader } from './entry-names.ts';
import { groupEntries, type EntryGroup, type EntryReader } from './group-entries.ts';
import { isPlace, jobKind, schoolKind, type JobKind, type SchoolKind } from './line-kind.ts';

const label = (words: string) => new RegExp(`^(?:${words})\\s*[:：]\\s*`, 'iu');

const JOB_LABELS: Labels<JobKind> = [
  [label('công ty|tên công ty|đơn vị|nơi làm việc|tổ chức|company|employer|organi[sz]ation|会社名?|勤務先|公司|單位|单位|회사명?'), 'company'],
  [label('vị trí|vị trí công việc|chức vụ|chức danh|vai trò|position|job title|title|role|役職|職種|职位|職位|职务|職務|직책|직위'), 'position'],
  [label('địa điểm|địa chỉ|location|勤務地|地点|地點|근무지'), 'place'],
];
const SCHOOL_LABELS: Labels<SchoolKind> = [
  [label('trường|tên trường|cơ sở đào tạo|school|university|institution|学校名?|學校|学校|학교명?'), 'school'],
  [label('bằng cấp|bằng|trình độ|degree|学位|學位|학위'), 'degree'],
  [label('địa điểm|location'), 'place'],
];

const JOB_NAMES: NameReader<JobKind> = { slots: 2, kindOf: jobKind, labels: JOB_LABELS };
const SCHOOL_NAMES: NameReader<SchoolKind> = { slots: 2, kindOf: schoolKind, labels: SCHOOL_LABELS, kindWithComma: 'degree' };

function readerOf<Kind extends string>(names: NameReader<Kind>): EntryReader {
  const kindOf = (text: string) => names.labels.find(([pattern]) => pattern.test(text))?.[1] ?? names.kindOf(text);
  return {
    slots: names.slots,
    kindOf,
    countNames: (lines) => readNames(lines, names).names.length,
    isPlace: (text, hasNames) => kindOf(text) === 'place' || isPlace(text, hasNames),
    startsWithOneDate: () => false,
  };
}

const JOB_READER = readerOf(JOB_NAMES);
const SCHOOL_READER: EntryReader = {
  ...readerOf(SCHOOL_NAMES),
  startsWithOneDate: (text) => schoolKind(text) !== null,
};

/** Sorts two names by what their words say. `null`: they do not say it. */
function orderOf<Kind extends string>([a, b]: readonly EntryName<Kind>[], first: Kind): 'as-is' | 'swapped' | null {
  if (!a || !b || a.kind === b.kind) return null;
  if (a.kind === first || (b.kind !== null && b.kind !== first)) return 'as-is';
  return 'swapped';
}

/** What most entries of the section have in front, for those whose words do not say it. */
function usualOrder<Kind extends string>(all: readonly EntryName<Kind>[][], first: Kind): 'as-is' | 'swapped' {
  const orders = all.map((names) => orderOf(names, first));
  const swapped = orders.filter((order) => order === 'swapped').length;
  return swapped > orders.filter((order) => order === 'as-is').length ? 'swapped' : 'as-is';
}

interface Job {
  position: string;
  company: string;
  location: string;
  /** The company stands above the title and the dates, so that a second title may follow under it. */
  isCompanyAbove: boolean;
  group: EntryGroup;
  extras: string[];
}

function readJobs(lines: readonly string[]): Job[] {
  const groups = groupEntries(lines, JOB_READER);
  const read = groups.map(({ head }) => readNames(head, JOB_NAMES));
  const usual = usualOrder(read.map(({ names }) => names), 'position');
  const jobs: Job[] = [];

  groups.forEach((group, index) => {
    const { names, place } = read[index];
    const [a, b, ...others] = names;
    const job: Job = { position: '', company: '', location: place, isCompanyAbove: false, group, extras: [] };

    if (a && b) {
      const [position, company] = (orderOf(names, 'position') ?? usual) === 'as-is' ? [a, b] : [b, a];
      job.position = position.text;
      job.company = company.text;
      job.isCompanyAbove = company === a && group.leading > 0 && group.head.length > 1;
      job.extras = others.map(({ text }) => text);
    } else if (a) {
      const above = jobs.at(-1);
      const isUnderCompany = above?.isCompanyAbove && a.kind !== 'company' && !a.isLabelled;
      if (a.kind === 'position' || isUnderCompany) job.position = a.text;
      else job.company = a.text;
      if (isUnderCompany) Object.assign(job, { company: above.company, location: place || above.location, isCompanyAbove: true });
    }
    jobs.push(job);
  });
  return foldCompanyLines(jobs);
}

const yearOf = (date: string | null | undefined) => Number(/(?:19|20)\d{2}/.exec(date ?? '')?.[0] ?? Number.NaN);

const hasDatesOf = ({ group }: Job, jobs: readonly Job[]) =>
  [group.dates?.startDate, group.dates?.endDate].every(
    (date) => !date || jobs.some((job) => job.group.dates?.startDate === date || job.group.dates?.endDate === date)
  );

/** A company with the dates of all its jobs, and the jobs below it with their own: the line is no job. */
function foldCompanyLines(jobs: readonly Job[]): Job[] {
  const kept: Job[] = [];
  let above: Job | null = null;
  jobs.forEach((job, index) => {
    const next = jobs[index + 1];
    const isOnlyTitle = (item: Job | undefined) => Boolean(item?.position && !item.company && jobKind(item.position) === 'position');
    const isCompanyLine =
      Boolean(job.company) && !job.position && job.group.dates !== null && job.group.body.length === 0 && isOnlyTitle(next) &&
      yearOf(next.group.dates?.startDate) >= yearOf(job.group.dates.startDate);
    if (isCompanyLine) {
      above = job;
      return;
    }
    if (above && isOnlyTitle(job)) {
      // Dates that none of the jobs repeats stay as a line of the first one.
      const isFirst = jobs[index - 1] === above;
      const extras = isFirst && !hasDatesOf(above, jobs.slice(index)) ? [above.group.datedText, ...job.extras] : job.extras;
      kept.push({ ...job, company: above.company, location: job.location || above.location, extras });
    } else {
      above = null;
      kept.push(job);
    }
  });
  return kept;
}

export function parseExperienceSection(lines: string[]): ExperienceEntry[] {
  return readJobs(lines).map(({ position, company, location, group: { dates, body }, extras }) => ({
    id: crypto.randomUUID(),
    company,
    position,
    ...(location ? { location } : {}),
    startDate: dates?.startDate ?? '',
    endDate: dates?.endDate ?? null,
    isCurrentRole: dates?.isCurrentRole ?? false,
    highlights: [...extras, ...body.map(({ text }) => text)].filter(Boolean),
    hidden: false,
  }));
}

export function parseVolunteerSection(lines: string[]): VolunteerEntry[] {
  return parseExperienceSection(lines).map(({ company, ...entry }) => ({ ...entry, organization: company }));
}

function splitDegreeAndField(raw: string): { degree: string; field: string } {
  const onlyField = /^(?:chuyên ngành|ngành)\s+(.+)$/iu.exec(raw.trim());
  if (onlyField) return { degree: '', field: onlyField[1].trim() };
  const match = /^(.+?)(?:\s+(?:in|chuyên ngành|ngành)\s+|\s*[,，]\s*)(.+)$/iu.exec(raw.trim());
  return match ? { degree: match[1].trim(), field: match[2].trim() } : { degree: raw.trim(), field: '' };
}

const GPA_RE = /(?:GPA|Điểm TB|Điểm trung bình|CGPA)\s*[:：]?\s*([0-9]+(?:[.,][0-9]+)?(?:\s*\/\s*[0-9]+(?:[.,][0-9]+)?)?)/i;
const FIELD_LABEL_RE = label('chuyên ngành|ngành|ngành học|major|field of study|専攻|专业|專業|전공');

/** Takes the grade out of a line; `gpa` is empty when it has none. */
function takeGpa(text: string): { text: string; gpa: string } {
  const match = GPA_RE.exec(text);
  if (!match) return { text, gpa: '' };
  const rest = text.replace(match[0], '').replace(/[(（]\s*[)）]/g, '').replace(/^[·|,:\s]+|[·|,:\s]+$/g, '').trim();
  return { text: rest, gpa: match[1].replace(/\s+/g, '') };
}

export function parseEducationSection(lines: string[]): EducationEntry[] {
  // The grade gets a line of its own: it is no name.
  const isGrade = (text: string) => takeGpa(text).text === '';
  const reader: EntryReader = {
    ...SCHOOL_READER,
    kindOf: (text) => (FIELD_LABEL_RE.test(text) ? 'field' : SCHOOL_READER.kindOf(text)),
    countNames: (head) => SCHOOL_READER.countNames(head.map((text) => takeGpa(text).text).filter((text) => text && !FIELD_LABEL_RE.test(text))),
  };
  const groups = groupEntries(lines, reader).map((group) => {
    const grades: string[] = [];
    const fields: string[] = [];
    const take = (text: string) => {
      const { text: rest, gpa } = takeGpa(text);
      if (gpa) grades.push(gpa);
      if (!FIELD_LABEL_RE.test(rest)) return rest;
      fields.push(rest.replace(FIELD_LABEL_RE, ''));
      return '';
    };
    const head = group.head.map(take).filter(Boolean);
    const notes = group.body.map(({ text }) => (isGrade(text) || !grades.length ? take(text) : text)).filter(Boolean);
    return { ...readNames(head, SCHOOL_NAMES), notes, grades, fields, dates: group.dates };
  });
  const usual = usualOrder(groups.map(({ names }) => names), 'school');

  return groups.map(({ names, place, notes, grades, fields, dates }) => {
    const [a, b, ...others] = names;
    let [school, degree] = [a, b];
    if (a && b) [school, degree] = (orderOf(names, 'school') ?? usual) === 'as-is' ? [a, b] : [b, a];
    else if (a?.kind === 'degree') [school, degree] = [b, a];
    const split = splitDegreeAndField(degree?.text ?? '');
    const field = [split.field, fields[0]].filter(Boolean).join(', ');

    return {
      id: crypto.randomUUID(),
      institution: [school?.text, place].filter(Boolean).join(', '),
      degree: split.degree,
      field,
      // One date alone is the year of the degree. With nothing at the end the PDF would say "Present".
      startDate: dates?.isRange ? dates.startDate : '',
      endDate: dates?.endDate ?? null,
      ...(grades[0] ? { gpa: grades[0] } : {}),
      highlights: [...others.map(({ text }) => text), ...grades.slice(1), ...fields.slice(1), ...notes].filter(Boolean),
      hidden: false,
    };
  });
}
