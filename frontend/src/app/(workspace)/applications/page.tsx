import type { Metadata } from 'next';
import React from 'react';
import { getTranslations } from 'next-intl/server';
import { JobTrackerView } from '@/features/job-tracker';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common.metadata');
  return {
    title: t('applicationsTitle'),
    description: t('applicationsDesc'),
  };
}

export default function ApplicationsPage() {
  return <JobTrackerView />;
}
