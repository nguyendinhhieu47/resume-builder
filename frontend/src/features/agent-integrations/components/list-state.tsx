'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/button';
import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';
import styles from './lists.module.css';

export function ListLoading({ label }: { label: string }) {
  return (
    <DelayedSkeletonContainer className={styles.list} ariaLabel={label}>
      {[0, 1].map((row) => (
        <div key={row} className={styles.row} aria-hidden="true">
          <Skeleton width={40} height={40} radius={12} />
          <div className={styles.text}>
            <Skeleton width={row === 0 ? '55%' : '40%'} height={15} radius={5} />
            <Skeleton width="70%" height={12} radius={4} />
          </div>
        </div>
      ))}
    </DelayedSkeletonContainer>
  );
}

export function ListError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useTranslations('workspace.integrations');
  return (
    <div className={styles.failure} role="alert">
      <p>{message}</p>
      <Button variant="outlined" size="s" onPress={onRetry}>
        {t('retry')}
      </Button>
    </div>
  );
}
