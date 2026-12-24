'use client';

import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BriefcaseBusiness, CloudOff, Download, EllipsisVertical, Plus, Search, SearchX, Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Fab } from '@/components/fab';
import { IconButton } from '@/components/icon-button';
import { MenuButton, type MenuEntry } from '@/components/menu';
import { PageHeader } from '@/components/page-header';
import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';
import { snackbars } from '@/components/snackbar';
import type { JobApplication, JobStatus } from '@/contracts/job-tracker.contract';
import { cx } from '@/lib/cx';
import { useShallowQueryParam } from '@/lib/url-state';
import { useMediaQuery } from '@/lib/use-media-query';

import { useApplications } from '../hooks/use-applications';
import { useReturnFocus } from '../hooks/use-return-focus';
import { filterApplications, firstStageWithItems, groupByStage, neighbourId } from '../lib/board';
import { applicationsToCsv } from '../lib/csv';
import { downloadCsv } from '../lib/download-csv';
import type { ApplicationFormValues } from '../lib/form-values';
import { ApplicationCard } from './application-card';
import { ApplicationDetails } from './application-details';
import { ApplicationFormDialog } from './application-form-dialog';
import { ApplicationsTable } from './applications-table';
import { Board } from './board';
import styles from './job-tracker-view.module.css';
import { ImportReportDialog } from './import-report-dialog';
import { StageTabs } from './stage-tabs';
import { TrackerEmpty } from './tracker-empty';
import { TRACKER_VIEWS, TrackerToolbar } from './tracker-toolbar';

const noSnackbars = () => false;

export function JobTrackerView() {
  const t = useTranslations('workspace.applications');
  const tracker = useApplications();
  const { items, documents, isLoading } = tracker;

  const [view, setView] = useShallowQueryParam('view', { defaultValue: 'kanban', allowedValues: TRACKER_VIEWS });
  const isPhone = useMediaQuery('(max-width: 639px)');
  const hasPanel = useMediaQuery('(min-width: 1200px)');
  const hasSnackbar = useSyncExternalStore(
    snackbars.subscribe,
    () => snackbars.getSnapshot().length > 0,
    noSnackbars,
  );

  const [query, setQuery] = useState('');
  const [isSearchOpen, setSearchOpen] = useState(false);
  const [chosenStage, setChosenStage] = useState<JobStatus | null>(null);
  // The one in the details; it stays while the sheet slides out. `opened` counts the openings.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isDetailsOpen, setDetailsOpen] = useState(false);
  const [opened, setOpened] = useState(0);
  const [form, setForm] = useState<{ key: number; isOpen: boolean; application: JobApplication | null }>({
    key: 0,
    isOpen: false,
    application: null,
  });
  const csvInput = useRef<HTMLInputElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const returnFocus = useReturnFocus(content);

  const shown = useMemo(() => filterApplications(items, query), [items, query]);
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const openId = isDetailsOpen ? selectedId : null;

  // The phone's first stage, chosen once: it must not change as cards move.
  if (!isLoading && chosenStage === null) setChosenStage(firstStageWithItems(items));
  const stage = chosenStage ?? 'saved';

  const search = (next: string) => {
    setQuery(next);
    // A phone shows one stage: go to one with matches rather than say that this one has none.
    const matches = filterApplications(items, next);
    if (next.trim() && matches.length > 0 && !matches.some((item) => item.status === stage)) {
      setChosenStage(firstStageWithItems(matches));
    }
  };
  const openDetails = (id: string) => {
    setSelectedId(id);
    setDetailsOpen(true);
    setOpened((count) => count + 1);
  };
  const closeDetails = () => {
    setDetailsOpen(false);
    returnFocus(selectedId);
  };
  const openForm = (application: JobApplication | null) =>
    setForm(({ key }) => ({ key: key + 1, isOpen: true, application }));

  const closeForm = () => {
    setForm((current) => ({ ...current, isOpen: false }));
    // For when the button that opened it went away with an application deleted elsewhere.
    returnFocus(selectedId);
  };

  const remove = (application: JobApplication) => {
    const next = neighbourId(shown, application.id);
    if (application.id === selectedId) setDetailsOpen(false);
    tracker.remove(application);
    returnFocus(next);
  };

  const move = async (application: JobApplication, next: JobStatus) => {
    const neighbour = neighbourId(shown, application.id);
    await tracker.move(application, next);
    // Only does something when the card, and the focus with it, turned out to be gone.
    returnFocus(neighbour);
  };

  const save = async (values: ApplicationFormValues) => {
    if (form.application) return tracker.edit(form.application, values);
    const error = await tracker.create(values);
    if (error === null) {
      // The new card must be in sight.
      setQuery('');
      setChosenStage(values.status);
    }
    return error;
  };

  const isEmpty = !isLoading && items.length === 0;
  const isPanelShown = hasPanel && isDetailsOpen && selected !== null;

  const menuItems: MenuEntry[] = [
    ...(isPhone
      ? [
          {
            kind: 'radio-group' as const,
            id: 'view',
            label: t('viewLabel'),
            value: view,
            options: [
              { id: 'kanban', label: t('tabKanban') },
              { id: 'table', label: t('tabTable') },
            ],
            onChange: (next: string) => setView(next === 'table' ? 'table' : 'kanban'),
          },
          { kind: 'divider' as const, id: 'divider' },
        ]
      : []),
    {
      id: 'import',
      label: t('importCsv'),
      icon: <Upload />,
      isDisabled: isLoading || tracker.isImporting,
      onAction: () => csvInput.current?.click(),
    },
    {
      id: 'export',
      label: t('exportCsv'),
      icon: <Download />,
      isDisabled: items.length === 0,
      onAction: () => downloadCsv(applicationsToCsv(items), 'ezcv-job-applications.csv'),
    },
  ];

  const renderContent = () => {
    if (isEmpty && tracker.loadFailure) {
      return (
        <TrackerEmpty
          icon={<CloudOff />}
          title={t('loadFailedTitle')}
          body={t(tracker.loadFailure === 'offline' ? 'loadFailedBody' : 'loadFailedServer')}
          actions={<Button onPress={tracker.reload}>{t('retry')}</Button>}
        />
      );
    }
    if (isEmpty) {
      return (
        <TrackerEmpty
          icon={<BriefcaseBusiness />}
          title={t('emptyTitle')}
          body={t('emptyBody')}
          actions={
            <>
              <Button icon={<Plus />} onPress={() => openForm(null)}>
                {t('addApplication')}
              </Button>
              <Button
                variant="tonal"
                icon={<Upload />}
                isLoading={tracker.isImporting}
                onPress={() => csvInput.current?.click()}
              >
                {t('importCsv')}
              </Button>
            </>
          }
        />
      );
    }
    if (!isLoading && shown.length === 0) {
      return (
        <TrackerEmpty
          icon={<SearchX />}
          title={t('noMatchTitle', { query: query.trim() })}
          actions={
            <Button variant="tonal" onPress={() => setQuery('')}>
              {t('clearSearch')}
            </Button>
          }
        />
      );
    }
    if (view === 'table') {
      return (
        <ApplicationsTable
          items={shown}
          isLoading={isLoading}
          selectedId={openId}
          onOpen={openDetails}
          onMove={move}
          onEdit={openForm}
          onDelete={remove}
        />
      );
    }
    if (isPhone) {
      const groups = groupByStage(shown);
      const cards = groups.find((group) => group.stage === stage)?.items ?? [];
      return (
        <StageTabs aria-label={t('thStage')} groups={groups} value={stage} onChange={setChosenStage} isLoading={isLoading}>
          {isLoading ? (
            <DelayedSkeletonContainer ariaLabel={t('loadingApps')} className={styles.cards}>
              <Skeleton height={100} radius={28} />
              <Skeleton height={100} radius={28} />
            </DelayedSkeletonContainer>
          ) : cards.length === 0 ? (
            <p className={styles.stageEmpty}>{query.trim() ? t('stageNoMatch') : t('stageEmpty')}</p>
          ) : (
            <ul className={styles.cards}>
              {cards.map((application) => (
                <li key={application.id}>
                  <ApplicationCard
                    application={application}
                    isSelected={application.id === openId}
                    onOpen={() => openDetails(application.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </StageTabs>
      );
    }
    return (
      <Board items={shown} isLoading={isLoading} selectedId={openId} onOpen={openDetails} onMove={move} />
    );
  };

  return (
    <div className={styles.page}>
      <PageHeader
        title={t('title')}
        count={isLoading || isEmpty ? undefined : t('count', { count: items.length })}
        actions={
          <>
            {isEmpty ? null : (
              <IconButton
                className={styles.phoneOnly}
                aria-label={t('search')}
                aria-expanded={isSearchOpen}
                onPress={() => {
                  setSearchOpen(!isSearchOpen);
                  // A search that cannot be seen must not hide cards.
                  setQuery('');
                }}
              >
                <Search />
              </IconButton>
            )}
            <MenuButton
              aria-label={t('moreActions')}
              placement="bottom end"
              trigger={
                <IconButton variant={isPhone ? 'standard' : 'tonal'} aria-label={t('moreActions')}>
                  <EllipsisVertical />
                </IconButton>
              }
              items={menuItems}
            />
            <Button className={styles.wideOnly} icon={<Plus />} onPress={() => openForm(null)}>
              {t('addApplication')}
            </Button>
          </>
        }
      />
      <input
        ref={csvInput}
        type="file"
        accept=".csv,text/csv"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Choosing the same file again must count as a change.
          event.target.value = '';
          if (file) void tracker.importCsv(file);
        }}
      />

      {isEmpty ? null : (
        <TrackerToolbar
          query={query}
          onQueryChange={search}
          view={view}
          onViewChange={setView}
          isSearchOpen={isSearchOpen}
        />
      )}

      <div ref={content} tabIndex={-1} className={styles.content}>
        {renderContent()}
        {isPanelShown || (!hasPanel && selected) ? (
          <ApplicationDetails
            key={hasPanel ? `panel-${opened}` : 'sheet'}
            mode={hasPanel ? 'panel' : 'sheet'}
            application={selected}
            documents={documents}
            isOpen={isDetailsOpen}
            onClose={closeDetails}
            onMove={(next) => void move(selected, next)}
            onEdit={() => openForm(selected)}
            onDelete={() => remove(selected)}
          />
        ) : null}
      </div>

      {isEmpty ? null : (
        <Fab
          icon={<Plus />}
          label={t('addApplication')}
          className={cx(styles.fab, hasSnackbar && styles.lifted)}
          onPress={() => openForm(null)}
        />
      )}

      <ApplicationFormDialog
        key={form.key}
        application={form.application}
        documents={documents}
        isOpen={form.isOpen}
        onClose={closeForm}
        onSave={save}
      />
      <ImportReportDialog
        report={tracker.importReport}
        onClose={() => {
          tracker.closeImportReport();
          returnFocus(null);
        }}
      />
    </div>
  );
}
