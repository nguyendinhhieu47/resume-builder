import type { Metadata } from 'next';
import React from 'react';
import { CoverLetterWorkbench } from '@/features/cover-letter';

export const metadata: Metadata = {
  title: 'Cover Letter Builder',
  description: 'Write clean cover letters paired with your resume and export them directly to PDF.',
};

interface CoverLetterPageProps {
  searchParams: Promise<{ id?: string }>;
}

export default async function CoverLetterBuilderPage({ searchParams }: CoverLetterPageProps) {
  const params = await searchParams;
  return <CoverLetterWorkbench documentId={params?.id} />;
}
