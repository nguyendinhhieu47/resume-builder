'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ChevronRight, Cpu, Trash2, X } from 'lucide-react';
import { WorkspaceAccount } from './workspace-account';
import styles from './workspace-shell.module.css';

interface WorkspaceMoreSheetProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Bottom sheet behind the mobile tab bar's "more" button: the workspace destinations that do not
 * fit in the tab bar (trash, AI agents / MCP) and the account controls the hidden sidebar holds.
 */
export function WorkspaceMoreSheet({ open, onClose }: WorkspaceMoreSheetProps) {
  const t = useTranslations('common.workspace');
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    panelRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className={styles.sheetLayer}>
      <button
        type="button"
        className={styles.sheetBackdrop}
        aria-label={t('close')}
        tabIndex={-1}
        onClick={onClose}
      />
      <div
        ref={panelRef}
        className={styles.sheetPanel}
        role="dialog"
        aria-modal="true"
        aria-label={t('more')}
        tabIndex={-1}
      >
        <div className={styles.sheetHeader}>
          <span className={styles.sheetTitle}>{t('more')}</span>
          <button
            type="button"
            className={styles.iconActionBtn}
            onClick={onClose}
            aria-label={t('close')}
          >
            <X size={14} />
          </button>
        </div>

        <nav className={styles.sheetLinks}>
          <Link href="/dashboard?tab=trash" className={styles.sheetLink} onClick={onClose}>
            <Trash2 size={16} />
            <span>{t('trash')}</span>
            <ChevronRight size={14} className={styles.sheetChevron} />
          </Link>
          <Link href="/settings/integrations" className={styles.sheetLink} onClick={onClose}>
            <Cpu size={16} />
            <span>{t('integrations')}</span>
            <ChevronRight size={14} className={styles.sheetChevron} />
          </Link>
        </nav>

        <WorkspaceAccount onNavigate={onClose} />
      </div>
    </div>
  );
}
