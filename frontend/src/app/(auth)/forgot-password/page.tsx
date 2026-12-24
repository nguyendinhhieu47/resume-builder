/**
 * @file page.tsx
 * @description Sets a new password with a code sent by email. Open to signed-in people too.
 */

import type { Metadata } from 'next';
import React from 'react';
import { getTranslations } from 'next-intl/server';

import { LinkButton } from '@/components/link-button';
import { ForgotPasswordForm } from '@/features/auth';

import styles from '../auth-layout.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('workspace.auth');
  return { title: t('forgotTitle'), description: t('forgotDescription') };
}

export default async function ForgotPasswordPage() {
  const t = await getTranslations('workspace.auth');

  return (
    <>
      <h1 className={styles.title}>{t('forgotTitle')}</h1>
      <ForgotPasswordForm />
      <LinkButton href="/login" variant="text" className={styles.back}>
        {t('backToSignIn')}
      </LinkButton>
    </>
  );
}
