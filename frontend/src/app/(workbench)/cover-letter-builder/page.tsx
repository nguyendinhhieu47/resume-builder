import type { Metadata } from 'next';
import React from 'react';
import { CoverLetterWorkbench } from '@/features/cover-letter';

export const metadata: Metadata = {
  title: 'Cover Letter Builder — Live Preview & Typst PDF',
  description: 'Draft ATS-ready cover letters synced with your resume and export vector PDFs via Typst.',
};

interface CoverLetterPageProps {
  searchParams: Promise<{ id?: string }>;
}

export default async function CoverLetterBuilderPage({ searchParams }: CoverLetterPageProps) {
  const params = await searchParams;
  return <CoverLetterWorkbench documentId={params?.id} />;
}
