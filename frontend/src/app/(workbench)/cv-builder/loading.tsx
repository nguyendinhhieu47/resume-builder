import React from 'react';
import {
  A4DocumentSkeleton,
  DelayedSkeletonContainer,
  Skeleton,
} from '@/components/skeleton';
import styles from './loading.module.css';

export default function CvBuilderLoading() {
  return (
    <DelayedSkeletonContainer className={styles.root} ariaLabel="Loading CV Builder">
      <div className={styles.toolbar}>
        <div className={styles.toolbarGroup}>
          <Skeleton width={32} height={32} radius={9999} />
          <Skeleton width={140} height={18} radius={6} />
        </div>
        <Skeleton width={320} height={34} radius={9999} />
        <div className={styles.toolbarGroup}>
          <Skeleton width={32} height={32} radius={9999} />
          <Skeleton width={118} height={34} radius={9999} />
        </div>
      </div>

      <div className={styles.stage}>
        <div className={styles.paneLeft}>
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className={styles.sectionRow}>
              <div className={styles.sectionMeta}>
                <Skeleton width={idx % 2 === 0 ? '42%' : '34%'} height={15} radius={5} />
                <Skeleton width={idx % 2 === 0 ? '68%' : '55%'} height={11} radius={4} />
              </div>
              <Skeleton width={28} height={24} radius={9999} />
            </div>
          ))}
        </div>

        <div className={styles.paneRight}>
          <Skeleton width={220} height={34} radius={9999} />
          <div className={styles.a4Wrap}>
            <A4DocumentSkeleton />
          </div>
        </div>
      </div>
    </DelayedSkeletonContainer>
  );
}
