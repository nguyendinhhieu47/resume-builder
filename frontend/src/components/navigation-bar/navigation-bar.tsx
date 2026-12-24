'use client';

import { cx } from '@/lib/cx';

import { NavigationLink, type NavigationItem } from '../navigation-rail/navigation-item';
import styles from './navigation-bar.module.css';

export interface NavigationBarProps {
  /** Three to five destinations. */
  items: [NavigationItem, NavigationItem, NavigationItem, NavigationItem?, NavigationItem?];
  activeId: string;
  'aria-label': string;
  className?: string;
}

/** The bottom navigation of small screens. The caller decides where it sticks. */
export function NavigationBar({ items, activeId, 'aria-label': ariaLabel, className }: NavigationBarProps) {
  return (
    <nav className={cx(styles.bar, className)} aria-label={ariaLabel}>
      <ul className={styles.list}>
        {items.map((item) =>
          item ? (
            <li key={item.id}>
              <NavigationLink item={item} isActive={item.id === activeId} />
            </li>
          ) : null,
        )}
      </ul>
    </nav>
  );
}
