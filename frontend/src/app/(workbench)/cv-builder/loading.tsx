import { useTranslations } from 'next-intl';

import { A4DocumentSkeleton, DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';

import styles from './loading.module.css';

const MODES = 5;
const ROWS = 7;

/** The builder's frame while the CV is fetched: EditorShell's measures, without its controls. */
export default function CvBuilderLoading() {
  const t = useTranslations('workbench.toolbar');
  return (
    <DelayedSkeletonContainer className={styles.root} ariaLabel={t('loading')}>
      <div className={styles.rail}>
        <Skeleton width={48} height={48} radius={9999} />
        {Array.from({ length: MODES }, (_, index) => (
          <Skeleton key={index} width={56} height={52} radius={16} />
        ))}
      </div>
      <div className={styles.column}>
        <div className={styles.bar}>
          <div className={styles.heading}>
            <Skeleton width="min(260px, 70%)" height={22} radius={8} />
            <Skeleton width={72} height={14} radius={6} />
          </div>
          <Skeleton className={styles.wideOnly} width={104} height={40} radius={9999} />
          <Skeleton className={styles.wideOnly} width={154} height={40} radius={9999} />
          <Skeleton className={styles.compactOnly} width={40} height={40} radius={9999} />
        </div>
        <div className={styles.stage}>
          <div className={styles.panel}>
            {Array.from({ length: ROWS }, (_, index) => (
              <Skeleton key={index} height={62} radius={20} />
            ))}
          </div>
          <div className={styles.preview}>
            <div className={styles.sheet} aria-hidden="true">
              <A4DocumentSkeleton />
            </div>
          </div>
        </div>
        <div className={styles.bottomBar}>
          {Array.from({ length: MODES }, (_, index) => (
            <Skeleton key={index} height={52} radius={16} />
          ))}
        </div>
      </div>
    </DelayedSkeletonContainer>
  );
}
