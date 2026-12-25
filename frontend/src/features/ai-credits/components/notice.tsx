'use client';

import type { ReactNode } from 'react';
import { CircleAlert, Info } from 'lucide-react';

import { cx } from '@/lib/cx';

import styles from './notice.module.css';

export interface NoticeProps {
  status?: 'info' | 'warning';
  /** Beside the text while there is room, else below it. */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** One thing to know, with what to do about it. The caller decides whether it is announced. */
export function Notice({ status = 'info', action, className, children }: NoticeProps) {
  const Icon = status === 'warning' ? CircleAlert : Info;
  return (
    <div className={cx(styles.notice, className)} data-status={status}>
      <Icon aria-hidden="true" />
      <p className={styles.text}>{children}</p>
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  );
}
