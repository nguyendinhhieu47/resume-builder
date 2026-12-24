'use client';

import type { ReactNode } from 'react';

import { cx } from '@/lib/cx';
import type { StatusRole } from '@/lib/status-role';

import styles from './badge.module.css';

export interface BadgeProps {
  /** Without children the badge is an 8px dot. */
  children?: ReactNode;
  status?: StatusRole;
  /** Required in practice for a dot that carries meaning on its own. */
  'aria-label'?: string;
  className?: string;
}

export function Badge({ children, status, 'aria-label': ariaLabel, className }: BadgeProps) {
  const isDot = children === undefined || children === null || children === false || children === '';

  return (
    <span
      className={cx(styles.badge, isDot && styles.dot, className)}
      data-status={status}
      // A span may only be named when it has a role; an unnamed dot is decoration.
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={isDot && !ariaLabel ? true : undefined}
    >
      {children}
    </span>
  );
}
