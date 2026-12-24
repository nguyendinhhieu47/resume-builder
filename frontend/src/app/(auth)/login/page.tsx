/**
 * @file page.tsx
 * @description The login page of the (auth) Route Group.
 */

import type { Metadata } from 'next';
import React from 'react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { LinkButton } from '@/components/link-button';
import { LoginForm } from '@/features/auth';
import { sanitizeInternalRedirect } from '@/lib/redirect';

import styles from '../auth-layout.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const [t, tAuth] = await Promise.all([
    getTranslations('common.auth'),
    getTranslations('workspace.auth'),
  ]);
  return { title: t('signIn'), description: tAuth('loginDescription') };
}

interface LoginPageProps {
  searchParams: Promise<{ redirectTo?: string | string[]; reset?: string | string[] }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { redirectTo, reset } = await searchParams;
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
      <h1 className={styles.title}>{t('signIn')}</h1>
      <p className={styles.lead}>
        {t('noAccount')} <Link href="/register">{t('createAccount')}</Link>
      </p>
      <LoginForm redirectTo={target} isPasswordReset={reset === '1'} />
      <LinkButton href="/dashboard" variant="text" className={styles.back}>
        {tAuth('backToDashboard')}
      </LinkButton>
    </>
  );
}
