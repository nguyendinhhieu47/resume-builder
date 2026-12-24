'use client';

import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';

import type { StoredDocumentRecord } from '@/lib/workspace-store';

import styles from './legacy-dialogs.module.css';

interface RenameDialogProps {
  doc: StoredDocumentRecord;
  /** A change of it is on its way, this one or another. */
  isBusy: boolean;
  onClose: () => void;
  /** Resolves to whether the new title is stored. */
  onRename: (id: string, title: string) => Promise<boolean>;
}

export function RenameDialog({ doc, isBusy, onClose, onRename }: RenameDialogProps) {
  const t = useTranslations('workspace.dashboard');
  const [title, setTitle] = useState(doc.title);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (isBusy || !title.trim()) return;
    if (await onRename(doc.id, title.trim())) onClose();
  };

  return (
    <div className={styles.modalBackdrop} onClick={onClose} role="dialog" aria-modal="true">
      <form
        className={styles.modalCard}
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => void save(event)}
      >
        <h3 style={{ margin: 0, fontSize: '18px', lineHeight: 1.35 }}>{t('modalRenameTitle')}</h3>
        <input
          type="text"
          className={styles.input}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          autoFocus
        />
        <div className={styles.modalFooter}>
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            {t('cancel')}
          </button>
          <button type="submit" className="btn btn--primary" disabled={isBusy}>
            {t('saveTitle')}
          </button>
        </div>
      </form>
    </div>
  );
}
