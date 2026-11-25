/**
 * @file error.tsx
 * @description Route-group-specific error boundary for the CV workbench.
 *
 * Confines faults to the workbench workspace without crashing the root layout
 * or the sticky Bare-Metal Heartbeat Bar at the bottom of the viewport.
 */

'use client';

import React, { useEffect } from 'react';

import styles from '@/app/error.module.css';

/**
 * WorkbenchError component.
 *
 * @param props - Next.js error props
 * @returns React Client Component
 */
export default function WorkbenchError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[Workbench Fault]:', error);
  }, [error]);

  return (
    <div className={styles.errorContainer} role="alert">
      <div className={styles.errorCode}>
        [WORKBENCH_KERNEL_FAULT: {error.digest ?? 'ERR_WORKSPACE_CRASH'}]
      </div>
      <h2 className={styles.errorMessage}>
        {error.message || 'The CV Workbench execution context encountered a critical fault.'}
      </h2>
      <button type="button" onClick={reset} className={styles.retryButton}>
        Re-mount Workbench Kernel
      </button>
    </div>
  );
}
