'use client';

import type { ReactNode } from 'react';

import { Shape } from '@/components/shape';

import styles from './tracker-empty.module.css';

export interface TrackerEmptyProps {
  icon: ReactNode;
  title: string;
  body?: string;
  actions: ReactNode;
}

/** Instead of the board: no applications yet, none that match, or none that could be loaded. */
export function TrackerEmpty({ icon, title, body, actions }: TrackerEmptyProps) {
  return (
    <div className={styles.empty}>
      <Shape name="cookie" size={96} className={styles.shape}>
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      </Shape>
      <h2 className={styles.title}>{title}</h2>
      {body ? <p className={styles.body}>{body}</p> : null}
      <div className={styles.actions}>{actions}</div>
    </div>
  );
}
