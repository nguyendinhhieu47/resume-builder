/**
 * @file error.tsx
 * @description Error boundary for a blog article, so a render fault stays inside
 * the article area instead of taking down the editorial layout.
 */

'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import styles from '@/app/error.module.css';

export default function ArticleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('editorial.blogPage.detail');

  useEffect(() => {
    console.error('[blog article]', error);
  }, [error]);

  return (
    <div className={styles.errorContainer} role="alert">
      <h2 className={styles.errorMessage}>{t('errorTitle')}</h2>
      <button type="button" onClick={reset} className={styles.retryButton}>
        {t('errorRetry')}
      </button>
      <Link href="/blog">{t('backNav')}</Link>
    </div>
  );
}
