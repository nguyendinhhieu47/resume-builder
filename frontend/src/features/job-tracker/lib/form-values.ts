/** What the add and edit form holds, and what of it is sent. */

import type { JobApplication, JobStatus } from '@/contracts/job-tracker.contract';
import type { NewJobApplication } from '@/lib/workspace-store';

/** What the database holds of a company or position, and of a salary. */
export const MAX_NAME = 200;
export const MAX_SALARY = 120;

export interface ApplicationFormValues {
  company: string;
  position: string;
  status: JobStatus;
  salaryRange: string;
  jobUrl: string;
  resumeId: string | null;
  coverLetterId: string | null;
  notes: string;
}

export function toFormValues(application: JobApplication | null): ApplicationFormValues {
  return {
    company: application?.company ?? '',
    position: application?.position ?? '',
    status: application?.status ?? 'saved',
    salaryRange: application?.salaryRange ?? '',
    jobUrl: application?.jobUrl ?? '',
    resumeId: application?.resumeId || null,
    coverLetterId: application?.coverLetterId || null,
    notes: application?.notes ?? '',
  };
}

function toStored(values: ApplicationFormValues) {
  return {
    company: values.company.trim(),
    position: values.position.trim(),
    status: values.status,
    salaryRange: values.salaryRange.trim() || null,
    jobUrl: values.jobUrl.trim() || null,
    resumeId: values.resumeId,
    coverLetterId: values.coverLetterId,
    notes: values.notes.trim() || null,
  };
}

/** `now` dates an application that was already sent. */
export function toNewApplication(values: ApplicationFormValues, now: string): NewJobApplication {
  return {
    ...toStored(values),
    jobDescription: null,
    appliedAt: values.status === 'saved' ? null : now,
    followUpAt: null,
  };
}

/** Only the edited fields, so that what changed elsewhere in the meantime is not overwritten. */
export function changedFields(
  application: JobApplication,
  values: ApplicationFormValues,
): Partial<JobApplication> {
  const before = toStored(toFormValues(application));
  const after = toStored(values);
  return Object.fromEntries(
    Object.entries(after).filter(([key, value]) => value !== before[key as keyof typeof before]),
  );
}
