import type { Metadata } from 'next';
import React from 'react';
import { getTranslations } from 'next-intl/server';
import { IntegrationsPanel } from '@/features/agent-integrations';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common.metadata');
  return {
    title: t('integrationsTitle'),
    description: t('integrationsDesc'),
  };
}

// Open to guests: the panel says what the page is for and offers sign-in; the API guards the data.
export default function AgentIntegrationsPage() {
  return <IntegrationsPanel />;
}
