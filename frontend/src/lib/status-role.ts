import type { JobStatus } from '@/contracts/job-tracker.contract';

/** Shared colour meanings; `styles/status.css` maps each one to its tokens. */
export const STATUS_ROLES = [
  'success',
  'warning',
  'attention',
  'neutral',
  'letter',
  'info',
  'progress',
  'closed',
] as const;

export type StatusRole = (typeof STATUS_ROLES)[number];

/** A missing score is "not scored"; 0 is a real, low score. */
export function atsScoreStatus(score: number | null | undefined): StatusRole {
  if (score === null || score === undefined || Number.isNaN(score)) return 'neutral';
  if (score >= 85) return 'success';
  if (score >= 65) return 'warning';
  return 'attention';
}

const JOB_STAGE_ROLES: Record<JobStatus, StatusRole> = {
  saved: 'neutral',
  applied: 'info',
  interviewing: 'progress',
  offer: 'success',
  rejected: 'closed',
};

export function jobStageStatus(stage: JobStatus): StatusRole {
  return JOB_STAGE_ROLES[stage];
}

export function statusAccentVar(role: StatusRole): string {
  return `var(--md-sys-color-status-${role})`;
}
