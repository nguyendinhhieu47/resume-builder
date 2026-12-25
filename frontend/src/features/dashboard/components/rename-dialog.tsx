'use client';

import { useId, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Dialog } from '@/components/dialog';
import { TextField } from '@/components/text-field';
import type { StoredDocumentRecord } from '@/lib/workspace-store';

import styles from './dialogs.module.css';

/** What the database holds. */
const TITLE_MAX = 200;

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
  const formId = useId();
  const [title, setTitle] = useState(doc.title);
  const [error, setError] = useState<'titleRequired' | 'renameFailed' | null>(null);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (isBusy) return;
    const next = title.trim();
    if (!next) return setError('titleRequired');
    if (next === doc.title) return onClose();
    setError(null);
    if (await onRename(doc.id, next)) onClose();
    else setError('renameFailed');
  };

  return (
    <Dialog
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      isDismissable={title === doc.title}
      closesOnBack
      title={t('modalRenameTitle')}
      closeLabel={t('close')}
      actions={
        <>
          <Button variant="text" onPress={onClose}>
            {t('cancel')}
          </Button>
          <Button type="submit" form={formId} isLoading={isBusy}>
            {t('saveTitle')}
          </Button>
        </>
      }
    >
      <form id={formId} className={styles.fields} onSubmit={(event) => void save(event)}>
        <TextField
          label={t('importTitleLabel')}
          value={title}
          onChange={(value) => {
            setTitle(value);
            setError(null);
          }}
          maxLength={TITLE_MAX}
          errorMessage={error ? t(error) : undefined}
          autoFocus
        />
      </form>
    </Dialog>
  );
}
