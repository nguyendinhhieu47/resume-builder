'use client';

import type { Ref } from 'react';
import { ProgressBar } from 'react-aria-components/ProgressBar';

import { shapeOutline, type ShapeName } from '@/components/shape/shape-paths';
import { cx } from '@/lib/cx';

import styles from './progress.module.css';

export type ProgressSize = 's' | 'm' | 'l';

export interface ProgressProps {
  ref?: Ref<HTMLDivElement>;
  /** 0–100. Without it the progress is indeterminate. */
  value?: number;
  'aria-label': string;
  className?: string;
}

export function LinearProgress({ value, className, ...props }: ProgressProps) {
  return (
    <ProgressBar
      {...props}
      value={value}
      isIndeterminate={value === undefined}
      className={cx(styles.linear, className)}
    >
      {({ percentage }) => (
        <span className={styles.track}>
          <span
            className={styles.fill}
            style={percentage === undefined ? undefined : { width: `${percentage}%` }}
          />
        </span>
      )}
    </ProgressBar>
  );
}

export function CircularProgress({
  value,
  size = 'm',
  className,
  ...props
}: ProgressProps & { size?: ProgressSize }) {
  return (
    <ProgressBar
      {...props}
      value={value}
      isIndeterminate={value === undefined}
      className={cx(styles.circular, styles[size], className)}
    >
      {({ percentage }) => (
        <svg viewBox="0 0 40 40" aria-hidden="true" focusable="false">
          <circle className={styles.ring} cx="20" cy="20" r="18" />
          {/* pathLength makes the dash lengths percentages; a 0 arc would still draw its caps. */}
          {percentage === 0 ? null : (
            <circle
              className={styles.arc}
              cx="20"
              cy="20"
              r="18"
              pathLength="100"
              strokeDasharray={`${percentage ?? 30} 100`}
            />
          )}
        </svg>
      )}
    </ProgressBar>
  );
}

const MORPH: ShapeName[] = ['soft-burst', 'cookie', 'pill', 'clover', 'flower'];
const OUTLINES = MORPH.map((name) => shapeOutline(name, 72));
// Ends where it began, so the loop has no jump.
const FRAMES = [...OUTLINES, OUTLINES[0]];

/** M3 Expressive's loading shape: it turns while morphing from one shape to the next. */
export function LoadingIndicator({
  size = 'm',
  className,
  ...props
}: {
  size?: ProgressSize;
  ref?: Ref<HTMLDivElement>;
  'aria-label': string;
  className?: string;
}) {
  return (
    <ProgressBar {...props} isIndeterminate className={cx(styles.indicator, styles[size], className)}>
      <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <path className={styles.morph} d={OUTLINES[0]}>
          <animate
            attributeName="d"
            dur="3.5s"
            repeatCount="indefinite"
            calcMode="spline"
            keyTimes={FRAMES.map((_, i) => i / (FRAMES.length - 1)).join(';')}
            keySplines={MORPH.map(() => '0.3 0 0.2 1').join(';')}
            values={FRAMES.join(';')}
          />
        </path>
        <path className={styles.still} d={OUTLINES[0]} />
      </svg>
    </ProgressBar>
  );
}
