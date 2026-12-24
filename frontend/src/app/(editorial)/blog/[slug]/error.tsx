/**
 * @file error.tsx
 * @description Error boundary for a blog article, so a render fault stays inside
 * the article area instead of taking down the editorial layout.
 */

'use client';

import React, { useEffect } from 'react';
import { TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { ErrorBoundaryProps } from '@/app/error-boundary-view';
import { StatusView } from '@/app/status-view';
import { Button } from '@/components/button';
import { LinkButton } from '@/components/link-button';

export default function ArticleError({ error, retry }: ErrorBoundaryProps) {
  const t = useTranslations('editorial.blogPage.detail');
  const tGeneral = useTranslations('common.general');

  useEffect(() => {
    console.error('[blog article]', error);
  }, [error]);

  return (
    <StatusView shape="soft-burst" icon={<TriangleAlert />} title={t('errorTitle')} isError>
      <Button onPress={() => retry()}>{t('errorRetry')}</Button>
      <LinkButton href="/blog" variant="tonal">
        {t('backNav')}
      </LinkButton>
      <LinkButton href="/" variant="text">
        {tGeneral('home')}
      </LinkButton>
    </StatusView>
  );
}
