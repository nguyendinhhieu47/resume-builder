/**
 * @file page.tsx
 * @description The register page of the (auth) Route Group.
 */

import type { Metadata } from 'next';
import React from 'react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { LinkButton } from '@/components/link-button';
import { RegisterForm, RegisterGuestHint } from '@/features/auth';
import { sanitizeInternalRedirect } from '@/lib/redirect';

import styles from '../auth-layout.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const [t, tAuth] = await Promise.all([
    getTranslations('common.auth'),
    getTranslations('workspace.auth'),
  ]);
  return { title: t('createAccount'), description: tAuth('registerDescription') };
}

interface RegisterPageProps {
  searchParams: Promise<{ redirectTo?: string | string[] }>;
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const { redirectTo } = await searchParams;
  const target = sanitizeInternalRedirect(
    typeof redirectTo === 'string' ? redirectTo : undefined,
    '/dashboard'
  );
  const [t, tAuth] = await Promise.all([
    getTranslations('common.auth'),
    getTranslations('workspace.auth'),
  ]);

  return (
    <>
      <h1 className={styles.title}>{t('createAccount')}</h1>
      <p className={styles.lead}>
        {t('hasAccount')} <Link href="/login">{t('signIn')}</Link>
      </p>
      <RegisterGuestHint />
      <RegisterForm redirectTo={target} />
      <LinkButton href="/dashboard" variant="text" className={styles.back}>
        {tAuth('backToDashboard')}
      </LinkButton>
    </>
  );
}
