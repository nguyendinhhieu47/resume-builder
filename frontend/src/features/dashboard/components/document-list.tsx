'use client';

import { useId } from 'react';
import { RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Card } from '@/components/card';

import { documentStatus } from '../lib/document-status';
import type { DocumentCollectionProps, DocumentItemProps } from './document-actions';
import { DocumentBadge } from './document-badge';
import styles from './document-list.module.css';
import { DocumentMenu } from './document-menu';
import { DocumentMeta } from './document-meta';
import { DocumentPreview } from './document-preview';
import { DocumentTitle } from './document-title';

/** The same documents as connected rows. */
export function DocumentList({ docs, busyIds, onlyHereIds, ...item }: DocumentCollectionProps) {
  return (
    <ul role="list" className={styles.list}>
      {docs.map((doc) => (
        <li key={doc.id}>
          <DocumentRow doc={doc} isBusy={busyIds.has(doc.id)} isOnlyHere={onlyHereIds.has(doc.id)} {...item} />
        </li>
      ))}
    </ul>
  );
}

function DocumentRow({ doc, now, isTrash, isBusy, isOnlyHere, actions }: DocumentItemProps) {
  const t = useTranslations('workspace.dashboard');
  const titleId = useId();
  const status = documentStatus(doc);

  return (
    <Card status={status.role} className={styles.row}>
      <DocumentPreview doc={doc} className={styles.preview} />
      <div className={styles.text}>
        <DocumentTitle id={titleId} doc={doc} isStatic={isTrash} />
        <DocumentMeta doc={doc} now={now} isOnlyHere={isOnlyHere} />
      </div>
      <div className={styles.badge}>
        <DocumentBadge status={status} />
      </div>
      <div className={styles.actions}>
        {isTrash ? (
          <Button
            variant="tonal"
            icon={<RotateCcw />}
            aria-describedby={titleId}
            isLoading={isBusy}
            onPress={() => actions.onRestore(doc.id)}
          >
            {t('restore')}
          </Button>
        ) : (
          <DocumentMenu doc={doc} isBusy={isBusy} actions={actions} />
        )}
      </div>
    </Card>
  );
}
