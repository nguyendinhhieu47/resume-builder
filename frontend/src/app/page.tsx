/**
 * @file page.tsx
 * @description Home Page (Portfolio & Engineering Workbench Overview).
 *
 * 100% Server Component in the Thin Routing Layer.
 * Renders the tactile schematic PortfolioPage feature component.
 */

import type { Metadata } from 'next';
import React from 'react';
import { getTranslations } from 'next-intl/server';

import { PortfolioPage } from '@/features/portfolio';
import { ScopedIntlProvider } from '@/i18n/scoped-intl-provider';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common.metadata');
  return {
    title: t('homeTitle'),
    description: t('homeDesc'),
  };
}

export default function HomePage() {
  return (
    <ScopedIntlProvider namespaces={['editorial']}>
      <PortfolioPage />
    </ScopedIntlProvider>
  );
}
