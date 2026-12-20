import type { Metadata } from 'next';
import React from 'react';
import { getTranslations } from 'next-intl/server';
import { TemplateGallery } from '@/features/cv-workbench';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common.metadata');
  return {
    title: t('templatesTitle'),
    description: t('templatesDesc'),
  };
}

export default async function WorkspaceTemplatesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { category } = await searchParams;
  return <TemplateGallery variant="workspace" initialCategory={category} />;
}
