'use client';

/**
 * @file sortable-bullet-list.tsx
 * @description Level 3 drag-and-drop wrapper for entry highlight / bullet lists
 * inside Projects, Experience, Education, and Volunteer forms.
 */

import React, { useMemo, useRef } from 'react';
import { usePointerReorder, type DragHandleProps } from '../../hooks/use-pointer-reorder';
import { DragDropIndicator, DragGhostChip } from './drag-visuals';
import styles from './editor-forms.module.css';

interface SortableBulletListProps {
  bullets: readonly string[];
  onReorder: (fromIndex: number, toIndex: number) => void;
  fallbackDragLabel?: string;
  className?: string;
  renderBullet: (
    bullet: string,
    index: number,
    handleProps: DragHandleProps,
    isDragging: boolean
  ) => React.ReactNode;
}

export function SortableBulletList({
  bullets,
  onReorder,
  fallbackDragLabel = 'Bullet point',
  className,
  renderBullet,
}: SortableBulletListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const itemIds = useMemo(() => bullets.map((_, idx) => String(idx)), [bullets]);

  const { activeDrag, getItemProps, getHandleProps } = usePointerReorder<string>({
    itemIds,
    listRef,
    onReorder: (_id, fromIndex, toIndex) => {
      onReorder(fromIndex, toIndex);
    },
  });

  return (
    <>
      <div ref={listRef} className={`${styles.draggableListWrap} ${className ?? ''}`}>
        {bullets.map((bullet, idx) => {
          const id = String(idx);
          const trimmed = bullet.trim();
          const previewLabel =
            trimmed.length > 48
              ? `${trimmed.slice(0, 48)}…`
              : trimmed || `${fallbackDragLabel} #${idx + 1}`;
          const isDraggingThis = activeDrag?.id === id;
          const itemProps = getItemProps(id, idx, previewLabel);
          const handleProps = getHandleProps(id, idx, previewLabel);

          return (
            <div
              key={idx}
              {...itemProps}
              className={`${styles.bulletDragWrap} ${isDraggingThis ? styles.draggingSource : ''}`}
            >
              {renderBullet(bullet, idx, handleProps, isDraggingThis)}
            </div>
          );
        })}

        {activeDrag ? <DragDropIndicator topPx={activeDrag.indicatorTopPx} /> : null}
      </div>

      {activeDrag ? (
        <DragGhostChip
          label={activeDrag.label}
          x={activeDrag.pointerX}
          y={activeDrag.pointerY}
        />
      ) : null}
    </>
  );
}
