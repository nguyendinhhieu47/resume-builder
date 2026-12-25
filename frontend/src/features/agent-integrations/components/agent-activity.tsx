'use client';

import { useId, useState } from 'react';
import { Pencil, ScanSearch, TriangleAlert, Undo2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/button';
import type { AgentAuditLog } from '@/contracts/agent.contract';
import { ApiError } from '@/lib/api-client';
import { restoreDocumentVersionRemote } from '@/lib/workspace/documents-repo';
import { getLocalDocuments } from '@/lib/workspace/local-documents';
import type { ListStatus } from '../hooks/use-agent-tokens';
import { describeActivity, type AgentAction } from '../lib/agent-activity';
import { isSignedOut } from '../lib/session';
import { focusOnAttach } from './focus';
import { formatWhen } from './format-when';
import { ListError, ListLoading } from './list-state';
import styles from './lists.module.css';

const ACTION_KEYS = {
  create_document: 'actionCreateDocument',
  update_document_content: 'actionUpdateContent',
  patch_document_content: 'actionPatchContent',
  update_document_design: 'actionUpdateDesign',
  restore_version: 'actionRestoreVersion',
  create_application: 'actionCreateApplication',
  update_application: 'actionUpdateApplication',
  export_document_pdf: 'actionExportPdf',
} as const satisfies Record<AgentAction, string>;

const ICONS = { edit: Pencil, read: ScanSearch, failed: TriangleAlert };

type Restore = { id: string; state: 'busy' | 'done' | 'missing' | 'failed' };

export function AgentActivity({
  logs,
  status,
  onRetry,
  onSignedOut,
}: {
  logs: AgentAuditLog[];
  status: ListStatus;
  onRetry: () => void;
  onSignedOut: () => void;
}) {
  const [now] = useState(() => new Date());
  const locale = useLocale();
  const t = useTranslations('workspace.integrations');
  const headingId = useId();
  // The names of the CVs this browser already knows; anything else is shown by its id.
  const [titles] = useState(() => new Map(getLocalDocuments().map((doc) => [doc.id, doc.title])));
  const [results, setResults] = useState<Record<string, Restore['state']>>({});
  // One at a time: two restores of the same CV would race.
  const busy = Object.values(results).includes('busy');

  const restore = async (entryId: string, documentId: string, versionId: string) => {
    const set = (state: Restore['state']) => setResults((prev) => ({ ...prev, [entryId]: state }));
    set('busy');
    try {
      await restoreDocumentVersionRemote(documentId, versionId);
      set('done');
    } catch (err) {
      if (isSignedOut(err)) onSignedOut();
      set(err instanceof ApiError && err.status === 404 ? 'missing' : 'failed');
    }
  };

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        {t('recentActivityTitle')}
      </h2>
      {status === 'loading' ? <ListLoading label={t('loadingActivity')} /> : null}
      {status === 'error' ? <ListError message={t('activityError')} onRetry={onRetry} /> : null}
      {status === 'ready' && logs.length === 0 ? <p className={styles.empty}>{t('noActivity')}</p> : null}
      {status === 'ready' && logs.length > 0 ? (
        <ul className={styles.list}>
          {logs.map((entry) => {
            const { action, tone, restore: target } = describeActivity(entry);
            const Icon = ICONS[tone];
            const words = action ? t(ACTION_KEYS[action]) : entry.toolName;
            const result = results[entry.id];
            const title = entry.targetId ? titles.get(entry.targetId) : undefined;
            // An application's id names nothing a person knows.
            const about =
              title ??
              (entry.targetId && !action?.endsWith('_application')
                ? t('docPrefix', { id: entry.targetId.slice(0, 8) })
                : null);

            return (
              <li key={entry.id} className={styles.row}>
                <span className={styles.icon} data-tone={tone} aria-hidden="true">
                  <Icon />
                </span>
                <div className={styles.text}>
                  <p className={styles.title}>
                    {tone === 'failed' ? t('failedAction', { action: words }) : words}
                  </p>
                  <p className={styles.meta}>
                    {entry.clientName || t('unknownClient')} ·{' '}
                    {formatWhen(entry.createdAt, now, locale)}
                    {about ? ` · ${about}` : null}
                  </p>
                  {/* Takes focus when the restore button gives way to it. */}
                  <p
                    className={styles.result}
                    role="status"
                    tabIndex={-1}
                    ref={result === 'done' ? focusOnAttach : undefined}
                  >
                    {result === 'done' ? t('restoredNotice') : null}
                    {result === 'failed' ? <span className={styles.error}>{t('restoreError')}</span> : null}
                    {result === 'missing' ? <span className={styles.error}>{t('restoreMissing')}</span> : null}
                  </p>
                </div>
                {target && result !== 'done' ? (
                  <Button
                    variant="tonal"
                    size="s"
                    icon={<Undo2 />}
                    className={styles.action}
                    aria-label={t('restoreAria', { action: words })}
                    isLoading={result === 'busy'}
                    isDisabled={busy && result !== 'busy'}
                    onPress={() => restore(entry.id, target.documentId, target.versionId)}
                  >
                    {t('restoreSnapshot')}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
