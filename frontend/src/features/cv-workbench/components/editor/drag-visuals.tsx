'use client';

/**
 * @file drag-visuals.tsx
 * @description Monochrome drag-and-drop visual primitives: drop insertion indicator line
 * and floating ghost chip following the pointer.
 */

import React from 'react';
import { GripVertical } from 'lucide-react';
import styles from './editor.module.css';

export function DragDropIndicator({ topPx }: { topPx: number }) {
  return (
    <div
      className={styles.dropIndicator}
      style={{ top: `${Math.round(topPx)}px` }}
      aria-hidden="true"
    >
      <span className={styles.dropIndicatorDot} />
    </div>
  );
}

export function DragGhostChip({
  label,
  x,
  y,
}: {
  label: string;
  x: number;
  y: number;
}) {
  return (
    <div
      className={styles.dragGhostChip}
      style={{
        left: `${Math.round(x + 14)}px`,
        top: `${Math.round(y - 14)}px`,
      }}
      aria-hidden="true"
    >
      <GripVertical size={13} />
      <span className={styles.dragGhostLabel}>{label}</span>
    </div>
  );
}
