import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';

import styles from './letter-status.module.css';

/** The editor's outline while the letter is read. Nothing can be typed that the letter would replace. */
export function LetterLoading({ label }: { label: string }) {
  return (
    <DelayedSkeletonContainer className={styles.loading} ariaLabel={label}>
      <div className={styles.loadingPanel}>
        <Skeleton height={44} radius={12} />
        <Skeleton height={70} radius={24} />
        <Skeleton height={60} radius={24} />
        <Skeleton height={60} radius={24} />
        <Skeleton height={280} radius={24} />
      </div>
      <Skeleton className={styles.loadingPreview} height="100%" radius={28} />
    </DelayedSkeletonContainer>
  );
}
