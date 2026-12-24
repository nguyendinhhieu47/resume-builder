'use client';

/**
 * What Button and LinkButton share. Kept apart, with `sideEffects: false` in this folder's
 * package.json, so that importing only LinkButton does not load React Aria.
 */

import type { ReactNode } from 'react';

import { cx } from '@/lib/cx';

import styles from './button.module.css';

export type ButtonVariant = 'filled' | 'tonal' | 'outlined' | 'text' | 'elevated';
export type ButtonSize = 's' | 'm' | 'l';

export function buttonClassName(variant: ButtonVariant, size: ButtonSize, className?: string) {
  return cx(styles.button, styles[variant], styles[size], className);
}

export function ButtonContent({
  icon,
  labelId,
  children,
}: {
  icon?: ReactNode;
  labelId?: string;
  children: ReactNode;
}) {
  return (
    <span className={styles.content}>
      {icon ? (
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span id={labelId} className={styles.label}>
        {children}
      </span>
    </span>
  );
}
