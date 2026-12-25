/**
 * @file page.tsx
 * @description The public pricing page.
 */

import type { Metadata } from 'next';
import React from 'react';
import { getTranslations } from 'next-intl/server';

// Not through the feature's index: that also holds what the editor asks the AI with.
import { PricingView } from '@/features/ai-credits/components/pricing-view';
import { ScopedIntlProvider } from '@/i18n/scoped-intl-provider';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common.metadata');
  return { title: t('pricingTitle'), description: t('pricingDesc') };
}

export default function PricingPage() {
  return (
    <ScopedIntlProvider namespaces={['billing', 'credits']}>
      <PricingView />
    </ScopedIntlProvider>
  );
}
