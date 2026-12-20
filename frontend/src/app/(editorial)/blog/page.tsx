/**
 * @file page.tsx
 * @description Technical Engineering Articles & RFCs Listing Page.
 *
 * 100% Server Component in the Thin Routing Layer.
 * Renders the tactile schematic BlogPage feature component.
 */

import type { Metadata } from 'next';
import React from 'react';
import { getTranslations } from 'next-intl/server';

import { BlogPage } from '@/features/blog';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common.metadata');
  return {
    title: t('blogTitle'),
    description: t('blogDesc'),
  };
}

export default async function BlogListingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { category } = await searchParams;
  return <BlogPage initialCategory={category} />;
}
