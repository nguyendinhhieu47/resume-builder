'use client';

import type { ReactNode } from 'react';

import { cx } from '@/lib/cx';

import { NavigationControl, type NavigationItem } from './navigation-item';
import styles from './navigation-rail.module.css';

export interface NavigationRailProps {
  items: NavigationItem[];
  activeId: string;
  fab?: ReactNode;
  header?: ReactNode;
  footer?: ReactNode;
  'aria-label': string;
  className?: string;
}

/** The vertical navigation of wide screens. */
export function NavigationRail({
  items,
  activeId,
  fab,
  header,
  footer,
  'aria-label': ariaLabel,
  className,
}: NavigationRailProps) {
  return (
    <nav className={cx(styles.rail, className)} aria-label={ariaLabel}>
      {header}
      {fab}
      <ul className={styles.list}>
        {items.map((item) => (
          <li key={item.id}>
            <NavigationControl item={item} isActive={item.id === activeId} />
          </li>
        ))}
      </ul>
      {footer ? <div className={styles.footer}>{footer}</div> : null}
    </nav>
  );
}
