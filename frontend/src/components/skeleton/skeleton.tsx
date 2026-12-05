import React from 'react';
import styles from './skeleton.module.css';

export interface DelayedSkeletonContainerProps {
  children: React.ReactNode;
  immediate?: boolean;
  className?: string;
  style?: React.CSSProperties;
  ariaLabel?: string;
}

/**
 * Delays skeleton visibility via CSS (`150ms`) to prevent flicker on fast local/cached loads.
 */
export function DelayedSkeletonContainer({
  children,
  immediate = false,
  className = '',
  style,
  ariaLabel = 'Loading content',
}: DelayedSkeletonContainerProps) {
  return (
    <div
      className={`${immediate ? '' : styles.delayedReveal} ${className}`.trim()}
      style={style}
      role="status"
      aria-live="polite"
      aria-label={ariaLabel}
    >
      {children}
    </div>
  );
}

export interface SkeletonProps {
  width?: string | number;
  height?: string | number;
  radius?: string | number;
  tone?: 'surface' | 'paper';
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Monochrome shimmer skeleton primitive aligned with design tokens.
 */
export function Skeleton({
  width = '100%',
  height = 14,
  radius,
  tone = 'surface',
  className = '',
  style,
}: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={`${styles.bone} ${tone === 'paper' ? styles.bonePaper : ''} ${className}`.trim()}
      style={{
        width,
        height,
        borderRadius: radius,
        ...style,
      }}
    />
  );
}

export interface A4DocumentSkeletonProps {
  width?: string | number;
  height?: string | number;
  className?: string;
  ariaLabel?: string;
}

/**
 * A4 paper-proportioned resume document skeleton for PDF Canvas and Public Resume loading states.
 */
export function A4DocumentSkeleton({
  width,
  height,
  className = '',
  ariaLabel = 'Generating live PDF preview',
}: A4DocumentSkeletonProps) {
  return (
    <div
      className={`${styles.a4Sheet} ${className}`.trim()}
      style={{ width, height }}
      role="status"
      aria-live="polite"
      aria-label={ariaLabel}
    >
      <div className={styles.a4Header}>
        <Skeleton tone="paper" width="44%" height={24} radius={6} />
        <Skeleton tone="paper" width="32%" height={13} radius={4} />
        <div className={styles.a4ContactRow}>
          <Skeleton tone="paper" width="22%" height={10} radius={4} />
          <Skeleton tone="paper" width="18%" height={10} radius={4} />
          <Skeleton tone="paper" width="24%" height={10} radius={4} />
        </div>
      </div>

      <div className={styles.a4Divider} />

      <div className={styles.a4Section}>
        <Skeleton tone="paper" width="24%" height={12} radius={4} />
        <Skeleton tone="paper" width="96%" height={10} radius={4} />
        <Skeleton tone="paper" width="88%" height={10} radius={4} />
      </div>

      <div className={styles.a4Divider} />

      <div className={styles.a4Section}>
        <Skeleton tone="paper" width="28%" height={12} radius={4} />
        <div className={styles.a4EntryHeader}>
          <Skeleton tone="paper" width="42%" height={12} radius={4} />
          <Skeleton tone="paper" width="18%" height={10} radius={4} />
        </div>
        <Skeleton tone="paper" width="94%" height={10} radius={4} />
        <Skeleton tone="paper" width="90%" height={10} radius={4} />
        <Skeleton tone="paper" width="76%" height={10} radius={4} />
      </div>

      <div className={styles.a4Section}>
        <div className={styles.a4EntryHeader}>
          <Skeleton tone="paper" width="38%" height={12} radius={4} />
          <Skeleton tone="paper" width="16%" height={10} radius={4} />
        </div>
        <Skeleton tone="paper" width="92%" height={10} radius={4} />
        <Skeleton tone="paper" width="82%" height={10} radius={4} />
      </div>

      <div className={styles.a4Divider} />

      <div className={styles.a4Section}>
        <Skeleton tone="paper" width="22%" height={12} radius={4} />
        <Skeleton tone="paper" width="85%" height={10} radius={4} />
        <Skeleton tone="paper" width="68%" height={10} radius={4} />
      </div>
    </div>
  );
}
