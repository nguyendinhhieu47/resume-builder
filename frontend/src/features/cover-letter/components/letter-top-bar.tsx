'use client';

import { ChevronDown, Download, EllipsisVertical, FileCode2, FileText, FileType2, Printer, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { EditorTopBar, SaveStatus, type EditorBack } from '@/components/editor-shell';
import { IconButton } from '@/components/icon-button';
import { MenuButton, type MenuEntry } from '@/components/menu';
import { workPlace } from '@/lib/workspace/tab-only';
import { TITLE_MAX } from '@/lib/workspace/types';

import type { LetterSaveState } from '../hooks/use-cover-letter';
import type { LetterExports } from '../hooks/use-letter-exports';
import styles from './letter-top-bar.module.css';

const SOLUTION_KEYS = {
  'signed-out': 'signIn',
  'other-account': 'downloadPdf',
  discarded: 'downloadPdf',
  quota: 'retry',
  failed: 'retry',
} as const;

interface LetterTopBarProps {
  title: string;
  onTitleChange: (title: string) => void;
  saveState: LetterSaveState;
  /** Tries again, signs in or downloads: what the save problem needs. */
  onSolveSave: () => void;
  exports: LetterExports;
  onSyncFromCv: () => void;
  back: EditorBack;
  isCompact: boolean;
}

/** The letter's name, whether it is saved, the PDF button and the rest in menus. */
export function LetterTopBar({
  title,
  onTitleChange,
  saveState,
  onSolveSave,
  exports,
  onSyncFromCv,
  back,
  isCompact,
}: LetterTopBarProps) {
  const t = useTranslations('workspace.coverLetter');
  const { isPdfLoading, downloadPdf, download, print } = exports;

  const isProblem =
    saveState !== 'new' && saveState !== 'saving' && saveState !== 'saved' && saveState !== 'local';

  const formats: MenuEntry[] = [
    { id: 'word', label: t('exportWord'), icon: <FileText />, onAction: () => download('word') },
    { id: 'markdown', label: t('exportMarkdown'), icon: <FileType2 />, onAction: () => download('markdown') },
    { id: 'json', label: t('exportJson'), icon: <FileCode2 />, onAction: () => download('json') },
  ];
  const more: MenuEntry[] = [
    { id: 'print', label: t('print'), icon: <Printer />, onAction: print },
    { id: 'sync', label: t('syncFromCv'), icon: <RefreshCw />, onAction: onSyncFromCv },
  ];

  return (
    <EditorTopBar
      back={back}
      title={
        <>
          <h1 className={styles.heading}>{title || t('defaultTitle')}</h1>
          <input
            type="text"
            className={styles.title}
            value={title}
            title={title}
            aria-label={t('titleAria')}
            autoComplete="off"
            maxLength={TITLE_MAX}
            onChange={(event) => onTitleChange(event.target.value)}
            onBlur={() => {
              if (!title.trim()) onTitleChange(t('defaultTitle'));
            }}
          />
        </>
      }
      status={
        saveState === 'new' ? (
          <span className={styles.newLetter}>{t('newLetter')}</span>
        ) : (
          <SaveStatus
            state={isProblem ? 'error' : saveState}
            label={t(isProblem ? (saveState === 'signed-out' ? 'saveSignedOut' : 'saveError') : saveState, { place: workPlace() })}
            retryLabel={t(isProblem ? SOLUTION_KEYS[saveState] : 'retry')}
            onRetry={onSolveSave}
          />
        )
      }
      actions={
        <>
          {isCompact ? (
            <IconButton
              variant="filled"
              aria-label={t('downloadPdf')}
              isDisabled={isPdfLoading}
              onPress={() => void downloadPdf()}
            >
              <Download />
            </IconButton>
          ) : (
            <span className={styles.split}>
              <Button
                className={styles.splitMain}
                icon={<Download />}
                isLoading={isPdfLoading}
                onPress={() => void downloadPdf()}
              >
                {t('downloadPdf')}
              </Button>
              <MenuButton
                aria-label={t('moreFormatsAria')}
                placement="bottom end"
                items={formats}
                trigger={
                  <IconButton variant="filled" className={styles.splitMenu} aria-label={t('moreFormatsAria')}>
                    <ChevronDown />
                  </IconButton>
                }
              />
            </span>
          )}
          <MenuButton
            aria-label={t('moreActions')}
            placement="bottom end"
            items={isCompact ? [...formats, { kind: 'divider', id: 'divider' }, ...more] : more}
            trigger={
              <IconButton aria-label={t('moreActions')}>
                <EllipsisVertical />
              </IconButton>
            }
          />
        </>
      }
    />
  );
}
