import type { Metadata } from 'next';
import React from 'react';
import { PublicResumeView } from '@/features/public-viewer';

interface PublicSharePageProps {
  params: Promise<{ username: string; slug: string }>;
}

export async function generateMetadata({ params }: PublicSharePageProps): Promise<Metadata> {
  const { username, slug } = await params;
  return {
    title: `${slug} — Shared Resume (@${username})`,
    description: `Public resume shared by @${username} on EzCV.`,
  };
}

export default async function PublicSharePage({ params }: PublicSharePageProps) {
  const { username, slug } = await params;
  return <PublicResumeView username={username} slug={slug} />;
}
