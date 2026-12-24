'use client';

import { useId } from 'react';
import { RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Card } from '@/components/card';

import { documentStatus } from '../lib/document-status';
import type { DocumentItemProps } from './document-actions';
import { DocumentBadge } from './document-badge';
import styles from './document-card.module.css';
import { DocumentMenu } from './document-menu';
import { DocumentMeta } from './document-meta';
import { DocumentPreview } from './document-preview';
import { DocumentTitle } from './document-title';

/** A document in the grid. The whole card opens it. */
export function DocumentCard({ doc, now, isTrash, isBusy, isOnlyHere, actions }: DocumentItemProps) {
  const t = useTranslations('workspace.dashboard');
  const titleId = useId();
  const status = documentStatus(doc);

  return (
    <Card status={status.role} className={styles.card}>
      <div className={styles.top}>
        <DocumentBadge status={status} />
        {isTrash ? null : <DocumentMenu doc={doc} isBusy={isBusy} actions={actions} />}
      </div>
      <DocumentTitle id={titleId} doc={doc} isStatic={isTrash} />
      <DocumentMeta doc={doc} now={now} isOnlyHere={isOnlyHere} />
      {isTrash ? (
        <Button
          variant="tonal"
          icon={<RotateCcw />}
          aria-describedby={titleId}
          isLoading={isBusy}
          className={styles.restore}
          onPress={() => actions.onRestore(doc.id)}
        >
          {t('restore')}
        </Button>
      ) : null}
      <DocumentPreview doc={doc} className={styles.preview} />
    </Card>
  );
}
