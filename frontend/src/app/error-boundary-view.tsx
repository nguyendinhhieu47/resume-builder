'use client';

import React, { useEffect } from 'react';
import { TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { LinkButton } from '@/components/link-button';

import { StatusView } from './status-view';

export interface ErrorBoundaryProps {
  error: Error & { digest?: string };
  retry: () => void;
}

/** What an error boundary of the app shell shows: one sentence, a retry and the way home. */
export function ErrorBoundaryView({
  error,
  retry,
  messageKey,
}: ErrorBoundaryProps & { messageKey: 'pageError' | 'builderError' }) {
  const t = useTranslations('common.general');

  useEffect(() => {
    console.error(`[${messageKey}]`, error);
  }, [error, messageKey]);

  return (
    <StatusView
      shape="soft-burst"
      icon={<TriangleAlert />}
      title={t(messageKey)}
      note={error.digest && t('errorCode', { code: error.digest })}
      isError
    >
      <Button onPress={() => retry()}>{t('retry')}</Button>
      <LinkButton href="/" variant="text">
        {t('home')}
      </LinkButton>
    </StatusView>
  );
}
