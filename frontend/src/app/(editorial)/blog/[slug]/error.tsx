/**
 * @file error.tsx
 * @description Route-group-specific error boundary for (editorial) articles.
 *
 * Confines faults to the editorial content viewport without crashing
 * the parent layout or the global HeartbeatBar.
 */

'use client';

import React, { useEffect } from 'react';

import styles from '@/app/error.module.css';

/**
 * EditorialError component.
 *
 * @param props - Next.js error props
 * @returns React Client Component
 */
export default function EditorialError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[Editorial Fault]:', error);
  }, [error]);

  return (
    <div className={styles.errorContainer} role="alert">
      <div className={styles.errorCode}>
        [EDITORIAL_DISPATCH_FAULT: {error.digest ?? 'ERR_ARTICLE_RENDER'}]
      </div>
      <h2 className={styles.errorMessage}>
        Failed to stream editorial document payload from content storage.
      </h2>
      <button type="button" onClick={reset} className={styles.retryButton}>
        Retry Document Fetch
      </button>
    </div>
  );
}
