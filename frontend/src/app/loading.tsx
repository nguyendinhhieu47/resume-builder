import React from 'react';

import styles from './loading.module.css';

/**
 * Global loading state aligned with the minimalist monochrome pill UI.
 */
export default function GlobalLoading() {
  return (
    <div className={styles.loadingContainer} role="status" aria-live="polite" aria-label="Loading">
      <div className={styles.loadingPill}>
        <span className={styles.spinner} aria-hidden="true" />
        <span className={styles.label}>Loading</span>
      </div>
    </div>
  );
}
