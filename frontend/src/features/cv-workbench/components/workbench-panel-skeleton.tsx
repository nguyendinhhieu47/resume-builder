'use client';

import { useTranslations } from 'next-intl';

import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';

import styles from './workbench-panel-skeleton.module.css';

/** The outline of a panel while its code loads. */
export function WorkbenchPanelSkeleton() {
  const t = useTranslations('workbench.toolbar');
  return (
    <DelayedSkeletonContainer className={styles.panel} ariaLabel={t('loadingPanel')}>
      <Skeleton width="50%" height={24} radius={8} />
      {Array.from({ length: 4 }, (_, index) => (
        <Skeleton key={index} height={64} radius={20} />
      ))}
    </DelayedSkeletonContainer>
  );
}
