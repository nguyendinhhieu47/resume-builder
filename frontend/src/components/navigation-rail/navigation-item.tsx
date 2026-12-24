'use client';

/** One destination of NavigationRail and NavigationBar. Links only: no React Aria. */

import type { ReactNode } from 'react';
import Link from 'next/link';

import { Badge } from '@/components/badge';

import styles from './navigation-item.module.css';

export interface NavigationItem {
  id: string;
  label: string;
  icon: ReactNode;
  href: string;
  /** A count on the icon; 0 shows nothing. */
  badge?: number;
}

export function NavigationLink({ item, isActive }: { item: NavigationItem; isActive: boolean }) {
  return (
    <Link href={item.href} className={styles.item} aria-current={isActive ? 'page' : undefined}>
      <span className={styles.pill}>
        <span className={styles.icon} aria-hidden="true">
          {item.icon}
        </span>
      </span>
      <span className={styles.label}>{item.label}</span>
      {/* After the label, so the link reads "Documents 3". */}
      {item.badge ? <Badge className={styles.badge}>{item.badge}</Badge> : null}
    </Link>
  );
}
