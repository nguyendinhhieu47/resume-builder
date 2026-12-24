import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import React from 'react';
import { PublicResumeView } from '@/features/public-viewer';

interface PublicSharePageProps {
  params: Promise<{ username: string; slug: string }>;
}

export async function generateMetadata({ params }: PublicSharePageProps): Promise<Metadata> {
  const { username, slug } = await params;
  const t = await getTranslations('workspace.publicViewer');
  return {
    title: t('metaTitle', { slug, username }),
    description: t('metaDescription', { username }),
  };
}

export default async function PublicSharePage({ params }: PublicSharePageProps) {
  const { username, slug } = await params;
  return <PublicResumeView username={username} slug={slug} />;
}
