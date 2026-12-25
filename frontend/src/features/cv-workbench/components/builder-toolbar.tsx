'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { History, Redo2, ShieldCheck, Undo2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Chip } from '@/components/chip';
import { EditorTopBar, SaveStatus, type EditorBack } from '@/components/editor-shell';
import { IconButton } from '@/components/icon-button';
import type { MenuEntry } from '@/components/menu';
import { snackbars } from '@/components/snackbar';
import { Tooltip } from '@/components/tooltip';
import { atsScoreStatus } from '@/lib/status-role';
import { useIsCompactLayout } from '@/lib/use-media-query';
import { workPlace } from '@/lib/workspace/tab-only';

import type { UseCvBuilderReturn } from '../hooks/use-cv-builder';
import { knownEditor, saveStatusView, signInHref } from './builder-frame';
import { BuilderMoreMenu } from './builder-more-menu';
import { ExportMenu, useCvExports } from './export-menu';
import { HistoryDialog } from './history-dialog';
import styles from './builder-toolbar.module.css';

/** An agent's change is news the user did not ask for, so it stays a little longer. */
const NOTICE_TIMEOUT_MS = 10_000;

interface BuilderToolbarProps {
  builder: UseCvBuilderReturn;
  back: EditorBack;
}

/** The CV's name, whether it is saved, and its actions. On phones, what does not fit is in ⋯. */
export function BuilderToolbar({ builder, back }: BuilderToolbarProps) {
  const { cv, canUndo, canRedo, undo, redo, versions, atsResult, setViewMode } = builder;
  const { remoteNotice, clearRemoteNotice } = builder;
  const t = useTranslations('workbench.toolbar');
  const tAgent = useTranslations('workbench.agent');
  const router = useRouter();
  const isCompact = useIsCompactLayout();
  const exports = useCvExports(cv);
  const [isHistoryOpen, setHistoryOpen] = useState(false);

  useEffect(() => {
    if (!remoteNotice) return;
    const client = knownEditor(remoteNotice.clientName);
    snackbars.add({
      text: client ? tAgent('updatedToast', { client }) : tAgent('updatedToastUnknown'),
      closeLabel: t('close'),
      timeoutMs: NOTICE_TIMEOUT_MS,
    });
    clearRemoteNotice();
  }, [remoteNotice, clearRemoteNotice, t, tAgent]);

  const title = cv.title.trim() || cv.content.personalInfo.fullName.trim() || t('untitled');
  // The very number the Check panel shows.
  const { score } = atsResult;

  const save = saveStatusView({
    saveStatus: builder.saveStatus,
    saveErrorKind: builder.saveErrorKind,
    hasConflict: builder.pendingRemoteUpdate !== null,
  });
  const solveSave = {
    retry: builder.retrySave,
    signIn: () => router.push(signInHref(builder.documentId)),
  };

  const overflow: MenuEntry[] = [
    { id: 'redo', label: t('redo'), icon: <Redo2 />, isDisabled: !canRedo, onAction: redo },
    { id: 'history', label: t('history'), icon: <History />, onAction: () => setHistoryOpen(true) },
    { id: 'ats', label: t('atsMenu', { score }), icon: <ShieldCheck />, onAction: () => setViewMode('ats') },
    { kind: 'divider', id: 'divider-formats' },
    ...exports.formats,
    { kind: 'divider', id: 'divider-settings' },
  ];

  return (
    <>
      <EditorTopBar
        back={back}
        title={
          <h1 className={styles.title} title={title}>
            {title}
          </h1>
        }
        status={
          <SaveStatus
            state={builder.saveStatus}
            label={t(`saveStatus.${save.label}`, { place: workPlace() })}
            retryLabel={save.action ? t(save.action) : undefined}
            onRetry={save.action ? solveSave[save.action] : undefined}
          />
        }
        actions={
          <>
            <Tooltip content={t('undoHint')}>
              <IconButton aria-label={t('undo')} isDisabled={!canUndo} onPress={undo}>
                <Undo2 />
              </IconButton>
            </Tooltip>
            <span className={styles.wideOnly}>
              <Tooltip content={t('redoHint')}>
                <IconButton aria-label={t('redo')} isDisabled={!canRedo} onPress={redo}>
                  <Redo2 />
                </IconButton>
              </Tooltip>
              <Tooltip content={`${t('history')} (${versions.length})`}>
                <IconButton
                  id="toolbar-history-btn"
                  aria-label={t('history')}
                  onPress={() => setHistoryOpen(true)}
                >
                  <History />
                </IconButton>
              </Tooltip>
              <Chip
                className={styles.score}
                status={atsScoreStatus(score)}
                icon={<ShieldCheck />}
                aria-label={t('atsOpen', { score })}
                onPress={() => setViewMode('ats')}
              >
                {t('atsBadge', { score })}
              </Chip>
            </span>
            <ExportMenu exports={exports} />
            <BuilderMoreMenu builder={builder} overflow={isCompact ? overflow : []} />
          </>
        }
      />
      <HistoryDialog builder={builder} isOpen={isHistoryOpen} onOpenChange={setHistoryOpen} />
    </>
  );
}
