'use client';

import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { CircleAlert, ClipboardPaste, FileUp } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { CircularProgress } from '@/components/progress';
import { TabList, TabPanel, Tabs } from '@/components/tabs';
import { TextField } from '@/components/text-field';
import { cx } from '@/lib/cx';

import styles from './import-cv-modal.module.css';

export type ImportMode = 'file' | 'paste';

interface ImportSourceStepProps {
  mode: ImportMode;
  onModeChange: (mode: ImportMode) => void;
  pastedText: string;
  onPastedTextChange: (text: string) => void;
  isParsing: boolean;
  /** Why the file or the text of the shown tab could not be read. */
  error: string | null;
  /** Back from the review: the pasted text gets the focus again. */
  isReturning: boolean;
  onFile: (file: File) => void;
}

const FORMATS = ['PDF', 'DOCX', 'JSON', 'MD', 'TXT'];

export function ImportSourceStep({
  mode,
  onModeChange,
  pastedText,
  onPastedTextChange,
  isParsing,
  error,
  isReturning,
  onFile,
}: ImportSourceStepProps) {
  const t = useTranslations('workspace.dashboard');
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setDragging] = useState(false);
  const [wasReturning] = useState(isReturning);

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // So that the same file can be picked again.
    event.target.value = '';
    if (file) onFile(file);
  };

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file && !isParsing) onFile(file);
  };

  return (
    <Tabs selectedKey={mode} onSelectionChange={(key) => onModeChange(key as ImportMode)}>
      <TabList
        aria-label={t('modalImportTitle')}
        items={[
          { id: 'file', label: t('importTabFile'), icon: <FileUp /> },
          { id: 'paste', label: t('importTabPaste'), icon: <ClipboardPaste /> },
        ]}
      />
      <TabPanel id="file" className={styles.panel}>
        <button
          type="button"
          className={cx(styles.dropzone, isDragging && styles.dragging)}
          aria-busy={isParsing}
          aria-disabled={isParsing}
          autoFocus
          onClick={() => {
            if (!isParsing) inputRef.current?.click();
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
        >
          {isParsing ? (
            <CircularProgress aria-label={t('importParsing')} />
          ) : (
            <FileUp className={styles.dropIcon} aria-hidden="true" />
          )}
          <span className={styles.dropTitle}>{t(isParsing ? 'importParsing' : 'importDropTitle')}</span>
          <span className={styles.muted}>{t('importDropHint')}</span>
          <span className={styles.formats} aria-hidden="true">
            {FORMATS.map((format) => (
              <span key={format} className={styles.format}>
                {format}
              </span>
            ))}
          </span>
        </button>
        <input ref={inputRef} type="file" accept=".pdf,.docx,.json,.md,.markdown,.txt" hidden onChange={pick} />
        {error ? (
          <p role="alert" className={styles.error}>
            <CircleAlert aria-hidden="true" />
            {error}
          </p>
        ) : null}
      </TabPanel>
      <TabPanel id="paste" className={styles.panel}>
        <TextField
          className={styles.paste}
          label={t('importTabPaste')}
          hideLabel
          placeholder={t('importPastePlaceholder')}
          multiline
          rows={8}
          value={pastedText}
          onChange={onPastedTextChange}
          errorMessage={error}
          autoFocus={wasReturning}
        />
      </TabPanel>
    </Tabs>
  );
}
