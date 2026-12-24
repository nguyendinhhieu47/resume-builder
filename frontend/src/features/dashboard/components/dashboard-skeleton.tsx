'use client';

import { useTranslations } from 'next-intl';

import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';

import type { DashboardLayout } from '../hooks/use-dashboard-layout';
import gridStyles from './document-grid.module.css';
import listStyles from './document-list.module.css';

/** The shape of the documents while they load. */
export function DashboardSkeleton({ layout }: { layout: DashboardLayout }) {
  const t = useTranslations('workspace.dashboard');
  const isGrid = layout === 'grid';

  return (
    <DelayedSkeletonContainer
      className={isGrid ? gridStyles.grid : listStyles.list}
      ariaLabel={t('loadingDocs')}
    >
      {Array.from({ length: isGrid ? 4 : 5 }, (_, index) => (
        <Skeleton
          key={index}
          height={isGrid ? 'auto' : 90}
          radius={isGrid ? 'var(--md-sys-shape-corner-extra-large)' : 'var(--md-sys-shape-corner-small)'}
          className={isGrid ? gridStyles.skeletonCard : undefined}
        />
      ))}
    </DelayedSkeletonContainer>
  );
}
