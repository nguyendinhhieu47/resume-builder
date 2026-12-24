import { useTranslations } from 'next-intl';

import { A4DocumentSkeleton, DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';

import styles from './public-viewer.module.css';

/** Shared by the route's loading screen and the wait for the document. */
export function PublicViewerSkeleton() {
  const t = useTranslations('workspace.publicViewer');
  return (
    <DelayedSkeletonContainer className={styles.viewer} ariaLabel={t('loading')}>
      <div className={styles.topBar}>
        <Skeleton width={48} height={48} radius="var(--md-sys-shape-corner-large)" />
        <div className={styles.heading}>
          <Skeleton width="min(190px, 100%)" height={20} radius={5} />
          <Skeleton width="min(130px, 100%)" height={12} radius={4} />
        </div>
      </div>
      <div className={styles.skeletonSheet}>
        <A4DocumentSkeleton ariaLabel={t('loading')} />
      </div>
    </DelayedSkeletonContainer>
  );
}
