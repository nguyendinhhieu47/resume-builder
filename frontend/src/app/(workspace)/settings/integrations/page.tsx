import type { Metadata } from 'next';
import React from 'react';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { verifySession } from '@/lib/auth/dal';
import { IntegrationsPanel } from '@/features/agent-integrations';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common.metadata');
  return {
    title: t('integrationsTitle'),
    description: t('integrationsDesc'),
  };
}

export default async function AgentIntegrationsPage() {
  const session = await verifySession();
  if (session.role === 'guest') {
    redirect('/register?redirectTo=/settings/integrations');
  }
  return <IntegrationsPanel />;
}
