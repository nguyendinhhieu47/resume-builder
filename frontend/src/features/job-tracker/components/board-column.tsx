'use client';

import { useState, type ReactNode } from 'react';
import { ChevronsLeftRight, ChevronsRightLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { CardButton } from '@/components/card-button';
import { IconButton } from '@/components/icon-button';
import type { JobStatus } from '@/contracts/job-tracker.contract';
import { cx } from '@/lib/cx';
import { jobStageStatus } from '@/lib/status-role';

import styles from './board-column.module.css';

export interface BoardColumnProps {
  stage: JobStatus;
  label: string;
  /** Unknown while loading. */
  count: number | null;
  /** Given to a column that can be collapsed. */
  isCollapsed?: boolean;
  onCollapsedChange?: (isCollapsed: boolean) => void;
  /** Whether a card is being dragged. */
  canDrop: boolean;
  onDrop: () => void;
  children: ReactNode;
}

export function BoardColumn({
  stage,
  label,
  count,
  isCollapsed = false,
  onCollapsedChange,
  canDrop,
  onDrop,
  children,
}: BoardColumnProps) {
  const t = useTranslations('workspace.applications');
  const [isOver, setOver] = useState(false);

  return (
    <section
      aria-label={label}
      data-status={jobStageStatus(stage)}
      className={cx(styles.column, isCollapsed && styles.collapsed, canDrop && isOver && styles.over)}
      onDragOver={(event) => {
        if (!canDrop) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        if (canDrop) onDrop();
      }}
    >
      {isCollapsed ? (
        <CardButton
          status={jobStageStatus(stage)}
          className={styles.expand}
          aria-expanded={false}
          aria-label={`${t('expandStage', { stage: label })}${count === null ? '' : ` (${count})`}`}
          onPress={() => onCollapsedChange?.(false)}
        >
          <span className={styles.slim}>
            <span className={styles.count}>{count}</span>
            <span className={styles.vertical}>{label}</span>
            <ChevronsLeftRight aria-hidden="true" />
          </span>
        </CardButton>
      ) : (
        <>
          <header className={styles.header}>
            <h2 className={styles.label}>{label}</h2>
            <span className={styles.count}>{count}</span>
            {onCollapsedChange ? (
              <IconButton
                size="s"
                aria-label={t('collapseStage', { stage: label })}
                aria-expanded
                className={styles.collapse}
                onPress={() => onCollapsedChange(true)}
              >
                <ChevronsRightLeft />
              </IconButton>
            ) : null}
          </header>
          {children}
        </>
      )}
    </section>
  );
}
