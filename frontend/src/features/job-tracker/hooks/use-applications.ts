'use client';

/**
 * The applications and every change to them. A change shows at once where that is safe; when it is
 * not stored, the person is told and the list goes back to what is stored.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';
import type { JobApplication, JobStatus } from '@/contracts/job-tracker.contract';
import { ApiError } from '@/lib/api-client';
import {
  clearAllWorkspaceClientData,
  createJobApplication,
  deleteJobApplicationItem,
  fetchWorkspaceDocumentSummaries,
  hasRegisteredSession,
  loadJobApplications,
  updateJobApplicationItem,
  type StoredDocumentSummary,
} from '@/lib/workspace-store';

import { parseApplicationsCsv } from '../lib/csv';
import { changedFields, toNewApplication, type ApplicationFormValues } from '../lib/form-values';
import { createSerialWrites } from '../lib/serial-writes';
import { createUndoableDeletes } from '../lib/undoable-deletes';
import { useStageLabels } from './use-stage-labels';

/** Why a form was not saved, in the person's language; null when it was. */
export type SaveError = string | null;

const NONE: ReadonlySet<string> = new Set();

export function useApplications() {
  const t = useTranslations('workspace.applications');
  const stageLabels = useStageLabels();
  const router = useRouter();

  const [all, setAll] = useState<JobApplication[]>([]);
  const [documents, setDocuments] = useState<StoredDocumentSummary[]>([]);
  const [isLoading, setLoading] = useState(true);
  /** The server could not be reached, so the list may be old. */
  const [isStale, setStale] = useState(false);
  /** Deleted on screen, not yet in storage. */
  const [hidden, setHidden] = useState<ReadonlySet<string>>(NONE);
  const [isImporting, setImporting] = useState(false);

  /** Each application as it was last stored: what a failed change goes back to. */
  const stored = useRef(new Map<string, JobApplication>());
  const [writes] = useState(createSerialWrites);
  const deletes = useRef<ReturnType<typeof createUndoableDeletes>>(null);
  const wasRegistered = useRef(false);

  const tell = useCallback((text: string) => snackbars.add({ text, closeLabel: t('close') }), [t]);

  /** The text for a change that was not stored. An ended session leads to the sign-in page. */
  const explain = useCallback(
    (error: unknown, text: string): string => {
      if (!(error instanceof ApiError)) return text;
      if (error.status === 403 && error.code === 'GUEST_QUOTA_EXCEEDED') return t('quotaReached');
      if (error.status === 401 && wasRegistered.current) {
        clearAllWorkspaceClientData();
        router.replace('/login?redirectTo=/applications');
        return t('signedOut');
      }
      return text;
    },
    [router, t],
  );

  // ── Loading ────────────────────────────────────────────────
  const load = useCallback(
    async (isCurrent: () => boolean) => {
      wasRegistered.current = hasRegisteredSession();
      const [{ items, error }, summaries] = await Promise.all([
        loadJobApplications(),
        fetchWorkspaceDocumentSummaries(),
      ]);
      if (!isCurrent()) return;
      stored.current = new Map(items.map((item) => [item.id, item]));
      setAll(items);
      setDocuments(summaries);
      setStale(Boolean(error));
      setLoading(false);
      if (!error) return;
      // Without a stored copy the page itself says that loading failed.
      const text = explain(error, items.length > 0 ? t('loadFailed') : '');
      if (text) tell(text);
    },
    [explain, t, tell],
  );

  // Once per page: another language must not load again and undo what is on screen.
  const firstLoad = useRef(load);
  useEffect(() => {
    let isCurrent = true;
    const frame = window.requestAnimationFrame(() => void firstLoad.current(() => isCurrent));
    return () => {
      isCurrent = false;
      window.cancelAnimationFrame(frame);
    };
  }, []);

  const reload = useCallback(() => {
    setLoading(true);
    void load(() => true);
  }, [load]);

  // ── Changing ───────────────────────────────────────────────
  const replace = useCallback(
    (next: JobApplication) => setAll((items) => items.map((item) => (item.id === next.id ? next : item))),
    [],
  );

  const update = useCallback(
    async (id: string, patch: Partial<JobApplication>): Promise<JobApplication> => {
      try {
        const { result, isLatest } = await writes.run(id, async () => {
          const updated = await updateJobApplicationItem(id, patch);
          if (!updated) throw new Error('The application is no longer stored');
          return updated;
        });
        stored.current.set(id, result);
        if (isLatest) replace(result);
        return result;
      } catch (error) {
        const before = stored.current.get(id);
        if (before && writes.isIdle(id)) replace(before);
        throw error;
      }
    },
    [replace, writes],
  );

  const move = useCallback(
    async (application: JobApplication, stage: JobStatus) => {
      if (application.status === stage) return;
      const { id, company } = application;
      setAll((items) => items.map((item) => (item.id === id ? { ...item, status: stage } : item)));
      try {
        await update(id, { status: stage });
      } catch (error) {
        const actual = stored.current.get(id)?.status ?? application.status;
        tell(explain(error, t('moveFailed', { company, stage: stageLabels[actual] })));
      }
    },
    [explain, stageLabels, t, tell, update],
  );

  const create = useCallback(
    async (values: ApplicationFormValues): Promise<SaveError> => {
      try {
        const created = await createJobApplication(toNewApplication(values, new Date().toISOString()));
        stored.current.set(created.id, created);
        setAll((items) => [created, ...items]);
        return null;
      } catch (error) {
        return explain(error, t('saveFailed'));
      }
    },
    [explain, t],
  );

  const edit = useCallback(
    async (application: JobApplication, values: ApplicationFormValues): Promise<SaveError> => {
      const patch = changedFields(application, values);
      if (Object.keys(patch).length === 0) return null;
      try {
        const saved = await update(application.id, patch);
        // The server cannot take a document off an application yet; say so rather than pretend.
        const isStillAttached =
          (patch.resumeId === null && saved.resumeId) || (patch.coverLetterId === null && saved.coverLetterId);
        if (isStillAttached) tell(t('unlinkFailed'));
        return null;
      } catch (error) {
        return explain(error, t('saveFailed'));
      }
    },
    [explain, t, tell, update],
  );

  // ── Deleting ───────────────────────────────────────────────
  const onDeleteFailed = useRef<(id: string, error: unknown) => void>(() => {});
  useEffect(() => {
    onDeleteFailed.current = (id, error) => {
      const company = stored.current.get(id)?.company ?? '';
      tell(explain(error, t('deleteFailed', { company })));
    };
  }, [explain, t, tell]);

  useEffect(() => {
    const current = createUndoableDeletes({
      snackbars,
      remove: deleteJobApplicationItem,
      onHiddenChange: setHidden,
      onDeleted: (id) => {
        stored.current.delete(id);
        setAll((items) => items.filter((item) => item.id !== id));
      },
      onFailed: (id, error) => onDeleteFailed.current(id, error),
    });
    deletes.current = current;
    window.addEventListener('pagehide', current.finish);
    return () => {
      window.removeEventListener('pagehide', current.finish);
      current.finish();
    };
  }, []);

  const remove = useCallback(
    ({ id, company }: JobApplication) =>
      deletes.current?.start(id, {
        text: t('deletedToast', { company }),
        undoLabel: t('undo'),
        closeLabel: t('close'),
      }),
    [t],
  );

  // ── CSV ────────────────────────────────────────────────────
  const importCsv = useCallback(
    async (file: File) => {
      setImporting(true);
      let added = 0;
      let total = 0;
      try {
        const text = await file.text().catch(() => null);
        if (text === null) return void tell(t('csvInvalidToast'));
        const { rows, skipped } = parseApplicationsCsv(text);
        total = rows.length;
        if (total + skipped === 0) return void tell(t('csvEmpty'));

        for (const row of rows) {
          const created = await createJobApplication(row);
          const position = added;
          added += 1;
          stored.current.set(created.id, created);
          // The rows of the file stay in their order, above what was there.
          setAll((items) => [...items.slice(0, position), created, ...items.slice(position)]);
        }
        tell(skipped > 0 ? t('csvImportedSkipped', { count: added, skipped }) : t('csvImported', { count: added }));
      } catch (error) {
        const stopped = t('csvStopped', { count: added, total });
        const reason = explain(error, stopped);
        tell(reason === stopped ? stopped : `${stopped} ${reason}`);
      } finally {
        setImporting(false);
      }
    },
    [explain, t, tell],
  );

  const items = useMemo(() => all.filter((item) => !hidden.has(item.id)), [all, hidden]);

  return { items, documents, isLoading, isStale, isImporting, reload, move, create, edit, remove, importCsv };
}
