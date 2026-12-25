'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';

import type { JobApplication } from '@/contracts/job-tracker.contract';
import type { NewJobApplication } from '@/lib/workspace-store';

import { parseApplicationsCsv } from '../lib/csv';
import { failureOf } from '../lib/failure';
import { importRows, type SkippedRow } from '../lib/import-rows';

/** An import that did not add every row of the file. */
export interface ImportReport {
  added: number;
  skipped: SkippedRow[];
  /** Why the import stopped early, in the person's language. */
  stopped: string | null;
}

export interface CsvImportOptions {
  /** The list as it is on the server now; its applications are not added again. */
  loadLatest: () => Promise<{ items: JobApplication[]; error: unknown }>;
  create: (row: NewJobApplication) => Promise<JobApplication>;
  onCreated: (created: JobApplication, position: number) => void;
  explainSave: (error: unknown) => string;
  tell: (text: string) => void;
}

export function useCsvImport({ loadLatest, create, onCreated, explainSave, tell }: CsvImportOptions) {
  const t = useTranslations('workspace.applications');
  const [isImporting, setImporting] = useState(false);
  const [report, setReport] = useState<ImportReport | null>(null);

  const run = useCallback(
    async (file: File) => {
      const text = await file.text().catch(() => null);
      if (text === null) return tell(t('csvInvalidToast'));
      // Without the current list, what is there already could be added twice.
      const latest = await loadLatest();
      if (latest.error) return tell(explainSave(latest.error));

      const { rows, skipped } = parseApplicationsCsv(text, latest.items);
      if (rows.length + skipped.length === 0) return tell(t('csvEmpty'));

      // The rows of the file stay in their order, above what was there.
      let position = 0;
      const result = await importRows(rows, async (row) => {
        onCreated(await create(row), position);
        position += 1;
      });
      const stopped = result.stoppedBy ? explainSave(result.stoppedBy) : null;
      // This page is about to give way to the sign-in page.
      if (stopped && failureOf(result.stoppedBy) === 'signedOut') return tell(stopped);

      const all = [...skipped, ...result.skipped].sort((a, b) => a.row - b.row);
      if (all.length === 0) tell(t('csvImported', { count: result.added }));
      else setReport({ added: result.added, skipped: all, stopped });
    },
    [create, explainSave, loadLatest, onCreated, t, tell],
  );

  const importCsv = useCallback(
    async (file: File) => {
      setImporting(true);
      await run(file).finally(() => setImporting(false));
    },
    [run],
  );

  return { importCsv, isImporting, report, closeReport: useCallback(() => setReport(null), []) };
}
