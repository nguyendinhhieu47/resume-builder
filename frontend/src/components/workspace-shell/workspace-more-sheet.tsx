'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { NavigationLinkItem } from '@/components/navigation-rail';
import { Sheet } from '@/components/sheet';

import styles from './workspace-more-sheet.module.css';

export interface WorkspaceMoreSheetProps {
  items: NavigationLinkItem[];
  activeId: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

/** The destinations that do not fit in the phone's bottom bar. */
export function WorkspaceMoreSheet({ items, activeId, isOpen, onOpenChange }: WorkspaceMoreSheetProps) {
  const t = useTranslations('common.workspace');

  return (
    <Sheet title={t('more')} isOpen={isOpen} onOpenChange={onOpenChange} closeLabel={t('close')}>
      <ul className={styles.list}>
        {items.map((item) => (
          <li key={item.id}>
            <Link
              href={item.href}
              className={styles.link}
              aria-current={item.id === activeId ? 'page' : undefined}
              onClick={() => onOpenChange(false)}
            >
              <span className={styles.icon} aria-hidden="true">
                {item.icon}
              </span>
              <span className={styles.label}>{item.label}</span>
              <ChevronRight className={styles.chevron} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
