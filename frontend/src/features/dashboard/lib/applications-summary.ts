import type { JobApplication } from '@/contracts/job-tracker.contract';
import { isSampleApplication } from '../../../lib/workspace/seed-data.ts';

export interface ApplicationsSummary {
  total: number;
  interviewing: number;
  offers: number;
}

/** `null` when there are no applications. */
export function summarizeApplications(items: JobApplication[]): ApplicationsSummary | null {
  const own = items.filter((item) => !isSampleApplication(item));
  if (own.length === 0) return null;
  return {
    total: own.length,
    interviewing: own.filter((item) => item.status === 'interviewing').length,
    offers: own.filter((item) => item.status === 'offer').length,
  };
}
