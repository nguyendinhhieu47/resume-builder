/**
 * @file page.tsx
 * @description The register page of the (auth) Route Group.
 */

import type { Metadata } from 'next';
import React from 'react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { LeaveAuthLink, RegisterForm } from '@/features/auth';
import { loginPath, sanitizeInternalRedirect } from '@/lib/redirect';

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
  const t = await getTranslations('common.auth');

  return (
    <>
      <h1 className={styles.title}>{t('createAccount')}</h1>
      <p className={styles.lead}>
        {t('hasAccount')} <Link href={loginPath(target)}>{t('signIn')}</Link>
      </p>
      <RegisterForm redirectTo={target} />
      <LeaveAuthLink className={styles.back} />
    </>
  );
}
