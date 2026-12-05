import type { Metadata } from 'next';
import React from 'react';
import { getTranslations } from 'next-intl/server';
import { CoverLetterWorkbench } from '@/features/cover-letter';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common.metadata');
  return {
    title: t('coverLetterTitle'),
    description: t('coverLetterDesc'),
  };
}

interface CoverLetterPageProps {
  searchParams: Promise<{ id?: string }>;
}

export default async function CoverLetterBuilderPage({ searchParams }: CoverLetterPageProps) {
  const params = await searchParams;
  return <CoverLetterWorkbench documentId={params?.id} />;
}
