'use client';

import { GripVertical } from 'lucide-react';

import { cx } from '@/lib/cx';

import type { DragHandleProps, DragItemProps } from '../../hooks/use-pointer-reorder';
import styles from './drag-visuals.module.css';

/** What marks a row for the reordering. Not its pointer handler: a finger on a row scrolls the list. */
export type DragRowData = Omit<DragItemProps<string>, 'onPointerDown'>;

export function dragRowData(props: DragItemProps<string>): DragRowData {
  return { 'data-drag-item-id': props['data-drag-item-id'], 'data-drag-group': props['data-drag-group'] };
}

/**
 * Where a row is dragged from, by mouse or finger. For the pointer only: the row's menu moves it
 * by keyboard, so screen readers are not told of a control they cannot use.
 */
export function DragHandle({ label, className, ...handlers }: DragHandleProps & { label: string; className?: string }) {
  return (
    <span {...handlers} className={cx(styles.handle, className)} title={label} aria-hidden="true">
      <GripVertical />
    </span>
  );
}

/** The line where the dragged row would land. */
export function DragDropIndicator({ topPx }: { topPx: number }) {
  return <div className={styles.indicator} style={{ top: Math.round(topPx) }} aria-hidden="true" />;
}

/** Follows the pointer with the name of what is dragged. */
export function DragGhostChip({ label, x, y }: { label: string; x: number; y: number }) {
  return (
    <div className={styles.ghost} style={{ left: Math.round(x + 14), top: Math.round(y - 20) }} aria-hidden="true">
      <GripVertical />
      <span className={styles.ghostLabel}>{label}</span>
    </div>
  );
}
