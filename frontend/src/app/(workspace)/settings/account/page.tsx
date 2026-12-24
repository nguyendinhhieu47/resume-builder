/**
 * @file page.tsx
 * @description The account page, for registered people.
 */

import type { Metadata } from 'next';
import React from 'react';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { AccountView } from '@/features/account';
import { readSessionUser } from '@/lib/auth/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common.metadata');
  return { title: t('accountTitle'), description: t('accountDesc') };
}

interface AccountPageProps {
  searchParams: Promise<{ edit?: string | string[] }>;
}

export default async function AccountPage({ searchParams }: AccountPageProps) {
  const isEditingEmail = (await searchParams).edit === 'email';

  // Here and not in the proxy, which would also turn away a person whose access token has expired.
  // The page renews it. A guest gets an account by registering; a visitor signs in to theirs.
  const user = await readSessionUser();
  if (!user || user.isAnonymous) {
    const target = `/settings/account${isEditingEmail ? '?edit=email' : ''}`;
    redirect(`${user ? '/register' : '/login'}?redirectTo=${encodeURIComponent(target)}`);
  }

  return <AccountView isEditingEmail={isEditingEmail} />;
}
