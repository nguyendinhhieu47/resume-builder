/**
 * @file not-found.tsx
 * @description The 404 page, for `notFound()` and unmatched routes.
 */

import React from 'react';
import { SearchX } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { LinkButton } from '@/components/link-button';

import { StatusView } from './status-view';

export default async function NotFound() {
  const t = await getTranslations('common.general');

  return (
    <StatusView shape="flower" icon={<SearchX />} title={t('notFound')}>
      <LinkButton href="/">{t('home')}</LinkButton>
    </StatusView>
  );
}
