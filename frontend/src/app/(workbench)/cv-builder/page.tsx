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

import { apiClient } from '@/lib/api-client';
import { DocumentAnswer } from '@/lib/workspace/answers';
import { documentTypeOf, toCvDetail } from '@/lib/workspace/seed-data';
import type { StoredDocumentRecord } from '@/lib/workspace/types';
import { loadMockCvDetail } from '@/mocks';
import { WorkbenchShell } from '@/features/cv-workbench';

import CvBuilderLoading from './loading';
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
 * The server's copy as it is stored, or nothing when the server cannot give it (guest without a
 * session, local-only document, too many requests, backend unreachable). Then the workbench looks
 * for it, also among the copies of the browser, and says so when there is none.
 */
async function loadServerDocument(id: string): Promise<StoredDocumentRecord | undefined> {
  try {
    const doc = await apiClient(`/documents/${encodeURIComponent(id)}`, {
      schema: DocumentAnswer,
      mockData: async () => (await loadMockCvDetail()) as StoredDocumentRecord,
      next: { tags: ['cv-detail'] },
    });
    // Mock mode returns the starter CV; only a document with the requested id is a server copy.
    return doc.id === id ? doc : undefined;
  } catch {
    return undefined;
  }
}

export default async function CvBuilderPage({ searchParams }: CvBuilderPageProps) {
  const params = await searchParams;
  if (!params?.id) {
    // No document to open: create one instead of showing a sample CV that is never saved.
    const template = params?.template ? `&template=${encodeURIComponent(params.template)}` : '';
    redirect(`/dashboard?create=1${template}`);
  }
  const serverDocument = await loadServerDocument(params.id);
  if (serverDocument && documentTypeOf(serverDocument) === 'cover_letter') {
    redirect(`/cover-letter-builder?id=${encodeURIComponent(params.id)}`);
  }
  const initialCv = serverDocument ? toCvDetail(serverDocument) : await loadMockCvDetail();

  const cv = params?.template
    ? { ...initialCv, templateId: params.template }
    : initialCv;

  return (
    <div className={styles.workspace}>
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
        loading={<CvBuilderLoading />}
      />
    </div>
  );
}
