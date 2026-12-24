'use client';

import type { ReactNode } from 'react';

import { cx } from '@/lib/cx';

import styles from './top-app-bar.module.css';

export interface TopAppBarProps {
  title: string;
  size?: 'small' | 'large';
  leading?: ReactNode;
  trailing?: ReactNode;
  headingLevel?: 1 | 2 | 3 | 4 | 5 | 6;
  className?: string;
}

export function TopAppBar({
  title,
  size = 'small',
  leading,
  trailing,
  headingLevel = 1,
  className,
}: TopAppBarProps) {
  const Heading = `h${headingLevel}` as const;

  return (
    <header className={cx(styles.bar, styles[size], className)}>
      {leading ? <div className={styles.leading}>{leading}</div> : null}
      <Heading className={styles.title}>{title}</Heading>
      {trailing ? <div className={styles.trailing}>{trailing}</div> : null}
    </header>
  );
}
