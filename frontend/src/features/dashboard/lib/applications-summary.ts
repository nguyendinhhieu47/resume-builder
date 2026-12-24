import type { JobApplication } from '@/contracts/job-tracker.contract';
import { SEED_APPLICATIONS } from '../../../lib/workspace/seed-data.ts';

export interface ApplicationsSummary {
  total: number;
  interviewing: number;
  offers: number;
}

/** Between when an application was made and when it was last changed. */
const age = ({ createdAt, updatedAt }: JobApplication) => Date.parse(updatedAt) - Date.parse(createdAt);

/**
 * The job tracker starts a guest off with examples; they are nobody's applications until they are
 * moved or edited. That moves `updatedAt`, while the time between an example's two dates is always
 * the same but for the milliseconds of making it.
 */
function isExample(item: JobApplication): boolean {
  return SEED_APPLICATIONS.some((seed) => seed.id === item.id && Math.abs(age(item) - age(seed)) < 1000);
}

/** `null` when there are no applications. */
export function summarizeApplications(items: JobApplication[]): ApplicationsSummary | null {
  const own = items.filter((item) => !isExample(item));
  if (own.length === 0) return null;
  return {
    total: own.length,
    interviewing: own.filter((item) => item.status === 'interviewing').length,
    offers: own.filter((item) => item.status === 'offer').length,
  };
}
