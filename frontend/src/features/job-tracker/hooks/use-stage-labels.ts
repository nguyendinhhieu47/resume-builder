'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';

import type { JobStatus } from '@/contracts/job-tracker.contract';

export type StageLabels = Record<JobStatus, string>;

export function useStageLabels(): StageLabels {
  const t = useTranslations('workspace.applications');
  return useMemo(
    () => ({
      saved: t('colSaved'),
      applied: t('colApplied'),
      interviewing: t('colInterviewing'),
      offer: t('colOffer'),
      rejected: t('colRejected'),
    }),
    [t],
  );
}
