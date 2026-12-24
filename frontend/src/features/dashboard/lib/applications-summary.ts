import type { JobApplication } from '@/contracts/job-tracker.contract';
import { SEED_APPLICATIONS } from '../../../lib/workspace/seed-data.ts';

export interface ApplicationsSummary {
  total: number;
  interviewing: number;
  offers: number;
}

/** The job tracker starts a guest off with examples; they are nobody's applications. */
function isExample(item: JobApplication): boolean {
  return SEED_APPLICATIONS.some((seed) => seed.id === item.id && seed.company === item.company);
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
