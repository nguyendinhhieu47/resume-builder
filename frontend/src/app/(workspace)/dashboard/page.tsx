import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { DashboardView } from '@/features/dashboard';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common.metadata');
  return {
    title: t('dashboardTitle'),
    description: t('dashboardDesc'),
  };
}

export default function DashboardPage() {
  return (
    <Suspense fallback={null}>
      <DashboardView />
    </Suspense>
  );
}
