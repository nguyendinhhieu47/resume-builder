'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';
import type { JobApplication, JobStatus } from '@/contracts/job-tracker.contract';
import { useLocalStorage } from '@/lib/use-local-storage';

import { useStageLabels } from '../hooks/use-stage-labels';
import { groupByStage } from '../lib/board';
import { ApplicationCard } from './application-card';
import { BoardColumn } from './board-column';
import styles from './board.module.css';

const REJECTED_OPEN_KEY = 'ezcv_tracker_rejected_open';

export interface BoardProps {
  items: JobApplication[];
  isLoading: boolean;
  selectedId: string | null;
  onOpen: (id: string) => void;
  onMove: (application: JobApplication, stage: JobStatus) => void;
}

/** One column per stage. Cards are dragged between them; the details' stage chips do the same. */
export function Board({ items, isLoading, selectedId, onOpen, onMove }: BoardProps) {
  const t = useTranslations('workspace.applications');
  const labels = useStageLabels();
  const [isRejectedOpen, setRejectedOpen] = useLocalStorage(REJECTED_OPEN_KEY, false);
  const [dragged, setDragged] = useState<JobApplication | null>(null);

  return (
    <div className={styles.board}>
      {groupByStage(items).map(({ stage, items: cards }, index) => (
        <BoardColumn
          key={stage}
          stage={stage}
          label={labels[stage]}
          count={isLoading ? null : cards.length}
          canDrop={dragged !== null && dragged.status !== stage}
          onDrop={() => {
            if (dragged) onMove(dragged, stage);
            setDragged(null);
          }}
          {...(stage === 'rejected' && {
            isCollapsed: !isRejectedOpen,
            onCollapsedChange: (isCollapsed: boolean) => setRejectedOpen(!isCollapsed),
          })}
        >
          {isLoading ? (
            // Announced once, by the first column.
            <DelayedSkeletonContainer ariaLabel={index === 0 ? t('loadingApps') : ''} className={styles.cards}>
              <Skeleton height={92} radius={20} />
              <Skeleton height={92} radius={20} />
            </DelayedSkeletonContainer>
          ) : (
            <ul className={styles.cards}>
              {cards.map((application) => (
                <li
                  key={application.id}
                  draggable
                  className={dragged?.id === application.id ? styles.dragged : undefined}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'move';
                    // Firefox drags nothing without data.
                    event.dataTransfer.setData('text/plain', application.company);
                    setDragged(application);
                  }}
                  onDragEnd={() => setDragged(null)}
                >
                  <ApplicationCard
                    application={application}
                    isSelected={application.id === selectedId}
                    onOpen={() => onOpen(application.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </BoardColumn>
      ))}
    </div>
  );
}
