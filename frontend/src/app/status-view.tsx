'use client';

import type { ReactNode } from 'react';

import { Shape, type ShapeName } from '@/components/shape';

import styles from './error.module.css';

/** The body of the 404 page and the error boundaries. */
export function StatusView({
  shape,
  icon,
  title,
  note,
  isError,
  children,
}: {
  shape: ShapeName;
  icon: ReactNode;
  title: string;
  /** A reference for a bug report. */
  note?: string;
  /** Announces the page and colours the shape as a failure. */
  isError?: boolean;
  /** The actions. */
  children: ReactNode;
}) {
  return (
    <div className={styles.page} role={isError ? 'alert' : undefined}>
      <Shape name={shape} size={160} className={isError ? styles.errorShape : styles.shape}>
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      </Shape>
      <h1 className={styles.title}>{title}</h1>
      {note ? <p className={styles.note}>{note}</p> : null}
      <div className={styles.actions}>{children}</div>
    </div>
  );
}
