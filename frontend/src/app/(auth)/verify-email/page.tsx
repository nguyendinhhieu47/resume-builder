/**
 * @file page.tsx
 * @description Confirms the email of the account just registered, or of an older one. Opening it
 * never sends an email.
 */

import type { Metadata } from 'next';
import React from 'react';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { VerifyEmailForm } from '@/features/auth';
import { readSessionUser } from '@/lib/auth/session';
import { sanitizeInternalRedirect, verifyEmailPath } from '@/lib/redirect';

import styles from '../auth-layout.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('workspace.auth');
  return { title: t('verifyTitle'), description: t('verifyDescription') };
}

interface VerifyEmailPageProps {
  searchParams: Promise<{ redirectTo?: string | string[]; sent?: string | string[] }>;
}

export default async function VerifyEmailPage({ searchParams }: VerifyEmailPageProps) {
  const { redirectTo, sent } = await searchParams;
  const target = sanitizeInternalRedirect(
    typeof redirectTo === 'string' ? redirectTo : undefined,
    '/dashboard'
  );

  // Here and not in the proxy, which would also turn away a person whose access token has expired
  // while they were reading their mail. The form renews it.
  const user = await readSessionUser();
  if (!user || user.isAnonymous) {
    redirect(`/login?redirectTo=${encodeURIComponent(verifyEmailPath(target))}`);
  }

  const t = await getTranslations('workspace.auth');
  return (
    <>
      <h1 className={styles.title}>{t('verifyTitle')}</h1>
      <VerifyEmailForm redirectTo={target} isSent={sent !== '0'} />
    </>
  );
}
