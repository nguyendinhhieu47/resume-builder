/**
 * @file page.tsx
 * @description CV Template Selection Route segment in (editorial) Route Group.
 *
 * 100% Server Component in the Thin Routing Layer.
 * Renders the interactive TemplateGallery feature component alongside the global Header and Footer.
 */

import type { Metadata } from 'next';
import React from 'react';
import { getTranslations } from 'next-intl/server';
// Not through the feature's index: that would send the whole editor to this page.
import { TemplateGallery } from '@/features/cv-workbench/components/templates/template-gallery';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common.metadata');
  return {
    title: t('templatesTitle'),
    description: t('templatesDesc'),
  };
}

export default async function TemplatesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { category } = await searchParams;
  return <TemplateGallery variant="public" initialCategory={category} />;
}
