'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Mail, Plus, Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Fab } from '@/components/fab';
import { IconButton } from '@/components/icon-button';
import { PageHeader } from '@/components/page-header';
import {
  getClientSessionSnapshot,
  getServerSessionSnapshot,
  subscribeClientSession,
} from '@/lib/auth/client-session';
import { cx } from '@/lib/cx';
import type { StoredDocumentRecord } from '@/lib/workspace-store';
import type { NewResumeChoice } from '@/lib/workspace/create-resume';

import { useApplicationsSummary } from '../hooks/use-applications-summary';
import { useDashboardDocuments } from '../hooks/use-dashboard-documents';
import { useDashboardLayout } from '../hooks/use-dashboard-layout';
import {
  countDocuments,
  filterDocuments,
  parseDocumentFilter,
  type DocumentFilter,
} from '../lib/document-filter';
import { pickNextStep } from '../lib/next-step';
import { ApplicationsCard } from './applications-card';
import { DashboardEmpty, type DashboardEmptyKind } from './dashboard-empty';
import { DashboardSkeleton } from './dashboard-skeleton';
import { DashboardTools } from './dashboard-tools';
import styles from './dashboard-view.module.css';
import type { DocumentActions } from './document-actions';
import { DocumentGrid } from './document-grid';
import { DocumentList } from './document-list';
import { ImportCvModal } from './import-cv-modal';
import { NewResumeModal } from './new-resume-modal';
import { NextStepCard } from './next-step-card';
import { RenameDialog } from './rename-dialog';
import { ShareDialog } from './share-dialog';

type OpenDialog =
  | { kind: 'create'; templateId: string | null }
  | { kind: 'import' }
  | { kind: 'rename' | 'share'; doc: StoredDocumentRecord };

const EMPTY_KIND: Record<DocumentFilter, DashboardEmptyKind> = {
  all: 'resumes',
  resume: 'resumes',
  cover_letter: 'letters',
  trash: 'trash',
};

export function DashboardView() {
  const t = useTranslations('workspace.dashboard');
  const tNav = useTranslations('common.nav');
  const router = useRouter();
  const searchParams = useSearchParams();
  const createParam = searchParams.get('create');
  const templateParam = searchParams.get('template');
  const filter = parseDocumentFilter(searchParams.get('tab'));
  const isTrash = filter === 'trash';

  const user = useSyncExternalStore(subscribeClientSession, getClientSessionSnapshot, getServerSessionSnapshot);
  const applications = useApplicationsSummary();
  const [layout, setLayout] = useDashboardLayout();
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  /** The document of the dialog is gone: the list is somebody else's now. */
  const closeDocumentDialog = useCallback(() => setDialog((open) => (open && 'doc' in open ? null : open)), []);
  const documents = useDashboardDocuments(isTrash, closeDocumentDialog);
  const documentsRef = useRef<HTMLElement>(null);

  const { active, trashed, loadedAt, creating, busyIds, onlyHereIds } = documents;
  const stored = isTrash ? trashed : active;
  const shown = useMemo(() => filterDocuments(stored ?? [], filter, search), [stored, filter, search]);
  const nextStep = useMemo(() => pickNextStep(active ?? []), [active]);
  const isOverviewShown =
    filter === 'all' && !search.trim() && active !== null && (nextStep.kind !== 'none' || applications !== null);

  // `?create=1` and `?template=` open the dialog.
  useEffect(() => {
    if (createParam !== '1' && !templateParam) return;
    const frame = requestAnimationFrame(() => setDialog({ kind: 'create', templateId: templateParam }));
    return () => cancelAnimationFrame(frame);
  }, [createParam, templateParam]);

  const closeCreate = useCallback(() => {
    setDialog(null);
    if (createParam || templateParam) router.replace('/dashboard', { scroll: false });
  }, [createParam, templateParam, router]);

  const openCreate = () => setDialog({ kind: 'create', templateId: null });
  const openImport = () => setDialog({ kind: 'import' });
  const createLetter = () => void documents.createLetter();
  /** On success the dialog stays, busy, until the editor replaces the page. */
  const createResume = (choice: NewResumeChoice) => documents.createResume(choice);

  /** The card goes with the document: focus must not fall to the top of the page. */
  const removeCard = async (change: Promise<boolean>) => {
    await change;
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) documentsRef.current?.focus({ preventScroll: true });
    });
  };

  const actions: DocumentActions = {
    username: user?.username || 'guest',
    onShare: (doc) => setDialog({ kind: 'share', doc }),
    onRename: (doc) => setDialog({ kind: 'rename', doc }),
    onDuplicate: (id) => void documents.duplicate(id),
    onTrash: (id) => void removeCard(documents.trash(id)),
    onRestore: (id) => void removeCard(documents.restore(id)),
  };

  const renderDocuments = () => {
    if (stored === null && !documents.isLoadFailed) return <DashboardSkeleton layout={layout} />;
    if (shown.length > 0) {
      const Collection = layout === 'grid' ? DocumentGrid : DocumentList;
      const marks = { busyIds, onlyHereIds };
      return <Collection docs={shown} now={loadedAt} isTrash={isTrash} actions={actions} {...marks} />;
    }
    const hasMatchesWithoutSearch = search.trim() !== '' && filterDocuments(stored ?? [], filter, '').length > 0;
    return (
      <DashboardEmpty
        kind={stored === null ? 'loadError' : hasMatchesWithoutSearch ? 'noMatch' : EMPTY_KIND[filter]}
        isCreatingLetter={creating === 'letter'}
        onCreateResume={openCreate}
        onImport={openImport}
        onCreateLetter={createLetter}
        onClearSearch={() => setSearch('')}
        onRetry={documents.retryLoad}
      />
    );
  };

  return (
    <div className={cx(styles.page, !isTrash && styles.withCreate)}>
      <PageHeader
        title={isTrash ? t('tabTrash') : t('title')}
        count={isTrash && trashed ? t('trashCount', { count: trashed.length }) : undefined}
        actions={
          isTrash ? undefined : (
            <>
              <div className={styles.wideActions}>
                <Button variant="tonal" icon={<Upload />} onPress={openImport}>
                  {t('importResume')}
                </Button>
                <Button
                  variant="tonal"
                  icon={<Mail />}
                  aria-label={t('newCoverLetter')}
                  isLoading={creating === 'letter'}
                  onPress={createLetter}
                >
                  {t('badgeCoverLetter')}
                </Button>
                <Button icon={<Plus />} isLoading={creating === 'resume'} onPress={openCreate}>
                  {t('newResume')}
                </Button>
              </div>
              <div className={styles.narrowActions}>
                <IconButton variant="tonal" aria-label={t('importResume')} onPress={openImport}>
                  <Upload />
                </IconButton>
                <IconButton
                  variant="tonal"
                  aria-label={t('newCoverLetter')}
                  isDisabled={creating === 'letter'}
                  onPress={createLetter}
                >
                  <Mail />
                </IconButton>
              </div>
            </>
          )
        }
      />
      {isTrash && trashed && trashed.length > 0 ? <p className={styles.trashHint}>{t('trashHint')}</p> : null}

      <DashboardTools
        search={search}
        onSearchChange={setSearch}
        filter={filter}
        onFilterChange={(next) =>
          router.replace(next === 'all' ? '/dashboard' : `/dashboard?tab=${next}`, { scroll: false })
        }
        counts={active ? countDocuments(active) : undefined}
        layout={layout}
        onLayoutChange={setLayout}
      />

      {isOverviewShown ? (
        <div className={styles.overview}>
          {nextStep.kind === 'none' ? null : (
            <NextStepCard
              step={nextStep}
              name={user && !user.isAnonymous ? user.name.trim() || user.username || '' : ''}
            />
          )}
          {applications ? <ApplicationsCard summary={applications} /> : null}
        </div>
      ) : null}

      <section
        ref={documentsRef}
        tabIndex={-1}
        aria-label={isTrash ? t('tabTrash') : t('title')}
        className={styles.documents}
      >
        {renderDocuments()}
      </section>

      {isTrash ? null : (
        <div className={styles.create}>
          <Fab icon={<Plus />} label={tNav('createCv')} className={styles.createButton} onPress={openCreate} />
        </div>
      )}

      {dialog?.kind === 'create' ? (
        <NewResumeModal
          preselectedTemplateId={dialog.templateId}
          isCreating={creating !== null}
          onClose={closeCreate}
          onConfirm={createResume}
        />
      ) : null}
      {dialog?.kind === 'import' ? (
        <ImportCvModal onClose={() => setDialog(null)} onConfirmImport={documents.importResume} />
      ) : null}
      {dialog?.kind === 'rename' ? (
        <RenameDialog
          doc={dialog.doc}
          isBusy={busyIds.has(dialog.doc.id)}
          onClose={() => setDialog(null)}
          onRename={documents.rename}
        />
      ) : null}
      {dialog?.kind === 'share' ? (
        <ShareDialog
          doc={dialog.doc}
          username={actions.username}
          isBusy={busyIds.has(dialog.doc.id)}
          onClose={() => setDialog(null)}
          onSave={documents.updateSharing}
          read={documents.readDocument}
          onSignedOut={documents.leaveSignedOut}
        />
      ) : null}
    </div>
  );
}
