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
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { ZodError } from 'zod';

import { CvDetailSchema, type CvDetail } from '@/contracts/cv.contract';
import { ApiError, apiClient } from '@/lib/api-client';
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

/**
 * Loads the server copy of a document, or the starter CV when there is none the server can serve
 * (guest without a session, local-only document, backend unreachable). The workbench then
 * hydrates the real document from the local workspace on the client.
 */
async function loadInitialCv(id: string): Promise<{ cv: CvDetail; serverDocument?: CvDetail }> {
  try {
    const doc = await apiClient(`/documents/${encodeURIComponent(id)}`, {
      schema: CvDetailSchema,
      mockData: loadMockCvDetail,
      next: { tags: ['cv-detail'] },
    });
    // Mock mode returns the starter CV; only a document with the requested id is a server copy.
    return { cv: doc, serverDocument: doc.id === id ? doc : undefined };
  } catch (err) {
    if (err instanceof ZodError) throw err;
    if (err instanceof ApiError && err.status !== 401 && err.status !== 404) throw err;
    return { cv: await loadMockCvDetail() };
  }
}

export default async function CvBuilderPage({ searchParams }: CvBuilderPageProps) {
  const params = await searchParams;
  if (!params?.id) {
    // No document to open: create one instead of showing a sample CV that is never saved.
    const template = params?.template ? `&template=${encodeURIComponent(params.template)}` : '';
    redirect(`/dashboard?create=1${template}`);
  }
  const { cv: initialCv, serverDocument } = await loadInitialCv(params.id);

  const cv = params?.template
    ? { ...initialCv, templateId: params.template }
    : initialCv;

  return (
    <main className={styles.workspace}>
      {/* The key gives every CV its own editor state: nothing of one shows in, or saves to, another. */}
      <WorkbenchShell
        key={params.id}
        cv={cv}
        initialDocument={serverDocument}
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
