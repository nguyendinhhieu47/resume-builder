'use client';

import { useId, type CSSProperties, type ReactNode } from 'react';

import { cx } from '@/lib/cx';

import { shapePath, type ShapeName } from './shape-paths';
import styles from './shape.module.css';

export interface ShapeProps {
  name: ShapeName;
  /** Width and height in CSS px. */
  size?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

/** A box clipped to one of the shapes; its background comes from `className` or `style`. */
export function Shape({ name, size = 40, className, style, children }: ShapeProps) {
  // Kept to characters that need no escaping inside url(#…).
  const clipId = `shape-${useId().replace(/[^\w-]/g, '')}`;

  return (
    <span
      className={cx(styles.shape, className)}
      style={{ width: size, height: size, clipPath: `url(#${clipId})`, ...style }}
    >
      <svg className={styles.defs} aria-hidden="true" focusable="false">
        <clipPath id={clipId} clipPathUnits="objectBoundingBox">
          <path d={shapePath(name)} transform="scale(0.01)" />
        </clipPath>
      </svg>
      {children}
    </span>
  );
}
