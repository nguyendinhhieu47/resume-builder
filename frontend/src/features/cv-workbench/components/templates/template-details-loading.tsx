'use client';

import { useTranslations } from 'next-intl';
import { X } from 'lucide-react';

import { NativeIconButton } from '@/components/native-icon-button';
import { Skeleton } from '@/components/skeleton';

import styles from './template-details-loading.module.css';

/**
 * Stands where the details will be while they load for the first time: beside the grid, or along
 * the bottom edge in a narrow window. It uses no React Aria, which is part of what is loading.
 */
export function TemplateDetailsLoading({ name, onClose }: { name: string; onClose: () => void }) {
  const t = useTranslations('editorial.templates');
  const common = useTranslations('common.general');

  return (
    <div className={styles.loading} data-loading-details="">
      <div className={styles.header}>
        <p className={styles.name}>{name}</p>
        <NativeIconButton aria-label={t('close')} onClick={onClose}>
          <X />
        </NativeIconButton>
      </div>
      <p role="status" className={styles.status}>
        {common('loading')}
      </p>
      <Skeleton height={40} radius={20} />
      <Skeleton height={56} radius={16} />
    </div>
  );
}
