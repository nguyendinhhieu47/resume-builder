/**
 * @file page.tsx
 * @description CV Builder route segment in (workbench) Route Group.
 *
 * 100% Server Component in the Thin Routing Layer.
 * Fetches initial CV on the server via `apiClient` with mock fallback,
 * and mounts the full Reactive Resume Builder interactive workbench.
 */

import type { Metadata } from 'next';
import React from 'react';
import { getTranslations } from 'next-intl/server';

import { CvDetailSchema } from '@/contracts/cv.contract';
import { apiClient } from '@/lib/api-client';
import { loadMockCvDetail } from '@/mocks';
import { WorkbenchShell } from '@/features/cv-workbench';

import styles from './cv-builder.module.css';

/**
 * Metadata for the CV Builder workbench.
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common.metadata');
  return {
    title: t('cvBuilderTitle'),
    description: t('cvBuilderDesc'),
  };
}

interface CvBuilderPageProps {
  searchParams: Promise<{
    template?: string;
    id?: string;
    tab?: string;
    section?: string;
    entry?: string;
  }>;
}

export default async function CvBuilderPage({ searchParams }: CvBuilderPageProps) {
  const params = await searchParams;
  const endpoint = params?.id
    ? `/documents/${encodeURIComponent(params.id)}`
    : '/cv/active';

  const initialCv = await apiClient(endpoint, {
    schema: CvDetailSchema,
    mockData: loadMockCvDetail,
    next: { tags: ['cv-detail'] },
  });

  const cv = params?.template
    ? { ...initialCv, templateId: params.template }
    : initialCv;

  return (
    <main className={styles.workspace}>
      <WorkbenchShell
        cv={cv}
        documentId={params?.id}
        initialUrlParams={{
          tab: params?.tab,
          section: params?.section,
          entry: params?.entry,
        }}
      />
    </main>
  );
}
