import React from 'react';
import styles from './editorial-skeleton.module.css';

export interface EditorialSkeletonProps {
  cards?: number;
}

/**
 * Shared 3-column editorial skeleton loading state for Templates and Blog routes.
 */
export function EditorialSkeleton({ cards = 6 }: EditorialSkeletonProps) {
  return (
    <div className={styles.page} role="status" aria-live="polite" aria-label="Loading content">
      <div className={styles.hero}>
        <div className={`${styles.bone} ${styles.titleBone}`} />
        <div className={`${styles.bone} ${styles.descBone}`} />
      </div>

      <div className={styles.toolbar}>
        <div className={styles.filterRow}>
          <div className={`${styles.bone} ${styles.pillsBone}`} />
          <div className={`${styles.bone} ${styles.searchBone}`} />
        </div>
        <div className={`${styles.bone} ${styles.countBone}`} />
      </div>

      <div className={styles.grid}>
        {Array.from({ length: cards }).map((_, idx) => (
          <div key={idx} className={styles.card}>
            <div className={`${styles.bone} ${styles.mediaBone}`} />
            <div className={`${styles.bone} ${styles.cardTitleBone}`} />
            <div className={`${styles.bone} ${styles.cardLineBone}`} />
            <div className={`${styles.bone} ${styles.cardLineShortBone}`} />
            <div className={`${styles.bone} ${styles.cardMetaBone}`} />
          </div>
        ))}
      </div>
    </div>
  );
}
