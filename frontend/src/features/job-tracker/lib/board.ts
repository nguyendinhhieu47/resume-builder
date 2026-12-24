/** What the board shows and where; pure, so that components only draw it. */

import type { JobApplication, JobStatus } from '@/contracts/job-tracker.contract';

/** In board order, left to right. */
export const JOB_STAGES = ['saved', 'applied', 'interviewing', 'offer', 'rejected'] as const satisfies readonly JobStatus[];

export function isJobStage(value: string): value is JobStatus {
  return (JOB_STAGES as readonly string[]).includes(value);
}

export interface StageGroup {
  stage: JobStatus;
  items: JobApplication[];
}

export function groupByStage(items: readonly JobApplication[]): StageGroup[] {
  return JOB_STAGES.map((stage) => ({ stage, items: items.filter((item) => item.status === stage) }));
}

const searchable = (text: string | null | undefined) => (text ?? '').normalize('NFC').toLowerCase();

/** Applications whose company, position or notes contain the query. */
export function filterApplications(items: JobApplication[], query: string): JobApplication[] {
  const wanted = searchable(query).trim();
  if (!wanted) return items;
  return items.filter((item) =>
    [item.company, item.position, item.notes].some((text) => searchable(text).includes(wanted)),
  );
}

/** The stage a phone, which shows one at a time, opens on. */
export function firstStageWithItems(items: readonly JobApplication[]): JobStatus {
  return JOB_STAGES.find((stage) => items.some((item) => item.status === stage)) ?? JOB_STAGES[0];
}

/** Where focus goes when `id` leaves the board: the next card of its stage, else the one before. */
export function neighbourId(items: readonly JobApplication[], id: string): string | null {
  const stage = items.find((item) => item.id === id)?.status;
  const column = items.filter((item) => item.status === stage);
  const index = column.findIndex((item) => item.id === id);
  if (index < 0) return null;
  return (column[index + 1] ?? column[index - 1])?.id ?? null;
}

/** The link of a job posting, only when following it is safe: anything may have been typed. */
export function safeJobUrl(raw: string | null | undefined): string | null {
  try {
    const url = new URL((raw ?? '').trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

const SHAPES = ['cookie', 'clover', 'soft-burst', 'flower'] as const;

/** A shape per application, so that cards are easier to tell apart. It means nothing. */
export function companyShape(id: string): (typeof SHAPES)[number] {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return SHAPES[hash % SHAPES.length];
}

const LETTER_OR_NUMBER = new RegExp('[\\p{L}\\p{N}]', 'u');

export function companyInitial(company: string): string {
  const letter = Array.from(company.normalize('NFC')).find((char) => LETTER_OR_NUMBER.test(char));
  return letter?.toUpperCase() ?? '';
}

/** A freshly loaded list with what changed here while it was on its way: added on top, or deleted. */
export function withLocalChanges(
  loaded: readonly JobApplication[],
  created: readonly JobApplication[],
  deleted: ReadonlySet<string>,
): JobApplication[] {
  const ids = new Set(loaded.map((item) => item.id));
  return [...created.filter((item) => !ids.has(item.id)), ...loaded].filter((item) => !deleted.has(item.id));
}
