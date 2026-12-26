'use client';

/** One destination of NavigationRail and NavigationBar: a link or a button. No React Aria. */

import type { ReactNode } from 'react';
import Link from 'next/link';

import { Badge } from '@/components/badge';

import styles from './navigation-item.module.css';

interface NavigationItemBase {
  id: string;
  label: string;
  icon: ReactNode;
  /** A count on the icon; 0 shows nothing. */
  badge?: number;
}

/** Goes to a page. The active one has `aria-current="page"`. */
export interface NavigationLinkItem extends NavigationItemBase {
  href: string;
  onPress?: never;
  isExpanded?: never;
  hasPopup?: never;
}

/**
 * Does something in place. What the active one announces depends on the kind of button:
 * - without `hasPopup` and `isExpanded` it switches a mode: every such button has `aria-pressed`,
 *   true on the active one;
 * - with either of them it opens something: `aria-expanded` and `aria-haspopup` say what, and
 *   the active one (the current page is inside) has `aria-current="true"`.
 */
export interface NavigationButtonItem extends NavigationItemBase {
  href?: never;
  onPress: () => void;
  /** Whether what the button opens is open. */
  isExpanded?: boolean;
  /** What the button opens. */
  hasPopup?: 'dialog' | 'menu';
}

export type NavigationItem = NavigationLinkItem | NavigationButtonItem;

export function NavigationControl({ item, isActive }: { item: NavigationItem; isActive: boolean }) {
  const content = (
    <>
      <span className={styles.pill}>
        <span className={styles.icon} aria-hidden="true">
          {item.icon}
        </span>
      </span>
      <span className={styles.label}>{item.label}</span>
      {/* After the label, so the control reads "Documents 3". */}
      {item.badge ? <Badge className={styles.badge}>{item.badge}</Badge> : null}
    </>
  );

  if (item.href !== undefined) {
    return (
      <Link
        href={item.href}
        className={styles.item}
        data-navigation-id={item.id}
        aria-current={isActive ? 'page' : undefined}
      >
        {content}
      </Link>
    );
  }

  const opens = item.hasPopup !== undefined || item.isExpanded !== undefined;

  return (
    <button
      type="button"
      className={styles.item}
      data-navigation-id={item.id}
      onClick={item.onPress}
      aria-expanded={item.isExpanded}
      aria-haspopup={item.hasPopup}
      aria-pressed={opens ? undefined : isActive}
      aria-current={opens && isActive ? 'true' : undefined}
    >
      {content}
    </button>
  );
}
