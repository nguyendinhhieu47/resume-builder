import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { CoverLetterWorkbench } from '@/features/cover-letter';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common.metadata');
  return {
    title: t('coverLetterTitle'),
    description: t('coverLetterDesc'),
  };
}

/** The letter's id is read in the browser: `?id=` appears without a navigation. */
export default function CoverLetterBuilderPage() {
  return (
    <Suspense>
      <CoverLetterWorkbench />
    </Suspense>
  );
}
