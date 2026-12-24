'use client';

import { useContext, type ReactNode } from 'react';

import { cx } from '@/lib/cx';

import { PageHeaderAccountContext } from './page-header-account';
import styles from './page-header.module.css';

export interface PageHeaderProps {
  /** The page's `h1`. */
  title: string;
  /** A short count beside the title, such as "7 applications". */
  count?: string;
  /** Beside the title while they fit, below it when they do not. */
  actions?: ReactNode;
  className?: string;
}

/** The top of a workspace page. On phones the workspace's account menu sits at its end. */
export function PageHeader({ title, count, actions, className }: PageHeaderProps) {
  const account = useContext(PageHeaderAccountContext);

  return (
    <header className={cx(styles.header, className)}>
      <div className={styles.main}>
        <div className={styles.heading}>
          <h1 className={styles.title}>{title}</h1>
          {count ? <p className={styles.count}>{count}</p> : null}
        </div>
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
      {account ? <div className={styles.account}>{account}</div> : null}
    </header>
  );
}
