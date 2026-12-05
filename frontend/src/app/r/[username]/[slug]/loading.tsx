import React from 'react';
import {
  A4DocumentSkeleton,
  DelayedSkeletonContainer,
  Skeleton,
} from '@/components/skeleton';
import styles from './loading.module.css';

export default function PublicResumeLoading() {
  return (
    <DelayedSkeletonContainer className={styles.wrapper} ariaLabel="Loading shared resume">
      <div className={styles.topBar}>
        <div className={styles.metaGroup}>
          <Skeleton width={190} height={16} radius={5} />
          <Skeleton width={130} height={11} radius={4} />
        </div>
        <Skeleton width={132} height={36} radius={9999} />
      </div>
      <div className={styles.a4Wrap}>
        <A4DocumentSkeleton />
      </div>
    </DelayedSkeletonContainer>
  );
}
