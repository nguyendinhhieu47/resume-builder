/**
 * @file page.tsx
 * @description The AI credits of a registered person.
 */

import type { Metadata } from 'next';
import React from 'react';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { CreditsView } from '@/features/ai-credits/components/credits-view';
import { CREDITS_PATH, shopPath } from '@/features/ai-credits/lib/shop-paths';
import { readSessionUser } from '@/lib/auth/session';
import { loginPath, registerPath } from '@/lib/redirect';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common.metadata');
  return { title: t('creditsTitle'), description: t('creditsDesc'), robots: { index: false } };
}

interface CreditsPageProps {
  searchParams: Promise<{ pack?: string | string[] }>;
}

export default async function CreditsPage({ searchParams }: CreditsPageProps) {
  // Here and not in the proxy, which would also turn away a person whose access token has expired.
  const user = await readSessionUser();
  if (!user || user.isAnonymous) {
    const { pack } = await searchParams;
    const here = shopPath(CREDITS_PATH, { pack: typeof pack === 'string' ? pack : null, from: null });
    redirect(user ? registerPath(here) : loginPath(here));
  }
  return <CreditsView />;
}
