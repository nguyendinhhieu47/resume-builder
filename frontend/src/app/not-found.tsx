/**
 * @file not-found.tsx
 * @description Global Not Found (404) page component.
 *
 * Rendered when `notFound()` is invoked or a route does not match.
 */

import Link from 'next/link';
import React from 'react';

import styles from './error.module.css';

/**
 * NotFound component for unmatched routes.
 *
 * @returns React Server Component
 */
export default function NotFound() {
  return (
    <div className={styles.errorContainer}>
      <div className={styles.errorCode}>[HTTP_STATUS_404: RESOURCE_NOT_FOUND]</div>
      <h2 className={styles.errorMessage}>
        The requested system route or entity does not exist in the routing table.
      </h2>
      <Link href="/" className={styles.retryButton}>
        Return to Control Center
      </Link>
    </div>
  );
}
