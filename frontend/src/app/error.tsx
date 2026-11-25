/**
 * @file error.tsx
 * @description Global Error Boundary for root route segment.
 *
 * Catches unhandled runtime exceptions and displays a structured recovery UI
 * without collapsing the root layout or system status bar.
 */

'use client';

import React, { useEffect } from 'react';

import styles from './error.module.css';

/**
 * Properties for Error boundary component provided by Next.js.
 */
export interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Global Error component.
 *
 * @param props - ErrorProps
 * @returns React Client Component
 */
export default function GlobalError({ error, reset }: ErrorProps) {
  useEffect(() => {
    // Log error to telemetry or console
    console.error('[GlobalError Boundary]:', error);
  }, [error]);

  return (
    <div className={styles.errorContainer} role="alert">
      <div className={styles.errorCode}>
        [SEGMENT_FAULT: {error.digest ?? 'ERR_RUNTIME_EXCEPTION'}]
      </div>
      <h2 className={styles.errorMessage}>
        {error.message || 'An unexpected system fault occurred in the active segment.'}
      </h2>
      <button type="button" onClick={reset} className={styles.retryButton}>
        Re-initialize Segment (Reset)
      </button>
    </div>
  );
}
