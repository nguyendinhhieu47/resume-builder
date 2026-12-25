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
import { beforeSessionEnds } from '@/lib/auth/end-session';
import {
  clearWorkspaceFor,
  createJobApplication,
  deleteJobApplicationItem,
  fetchWorkspaceDocumentSummaries,
  holdApplicationDelete,
  isApplicationStored,
  loadJobApplications,
  releaseApplicationDelete,
  updateJobApplicationItem,
  type NewJobApplication,
  type StoredDocumentSummary,
} from '@/lib/workspace-store';
import { checkAuthor, createWorkOwner, type WorkOwner } from '@/lib/workspace/work-owner';

import { withLocalChanges } from '../lib/board';
import { failureOf, type Failure } from '../lib/failure';
import { changedFields, toNewApplication, type ApplicationFormValues } from '../lib/form-values';
import { createSerialWrites } from '../lib/serial-writes';
import { openUndoNews } from '../lib/undo-news';
import { createUndoableDeletes } from '../lib/undoable-deletes';
import { useCsvImport } from './use-csv-import';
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
  /** Why the list could not be loaded, so that it may be old. */
  const [loadFailure, setLoadFailure] = useState<Failure | null>(null);
  /** Deleted on screen, not yet in storage. */
  const [hidden, setHidden] = useState<ReadonlySet<string>>(NONE);

  /** Each application as it was last stored: what a failed change goes back to. */
  const stored = useRef(new Map<string, JobApplication>());
  const [writes] = useState(createSerialWrites);
  const deletes = useRef<ReturnType<typeof createUndoableDeletes>>(null);
  /** Whose list is open. Changes are made for them, whoever signs in in another tab. */
  const owner = useRef<WorkOwner>(null);
  const ownerOf = useCallback(() => (owner.current ??= createWorkOwner()), []);
  /** All that was added and deleted here: a list still on its way does not know of it. */
  const created = useRef<JobApplication[]>([]);
  const deleted = useRef(new Set<string>());
  /** The person is on another page, or signed out. */
  const hasLeft = useRef(false);

  const tell = useCallback((text: string) => snackbars.add({ text, closeLabel: t('close') }), [t]);

  /** The text for a change that was not stored. An ended session leads to the sign-in page. */
  const explain = useCallback(
    (error: unknown, text: string): string => {
      const author = ownerOf();
      const access = author.access();
      // What was typed stays on the page: the author may come back in the other tab.
      if (access === 'other-account' || access === 'discarded') return t('otherAccount');
      if (failureOf(error) !== 'signedOut' || author.isGuest || hasLeft.current) return text;
      clearWorkspaceFor('expired');
      router.replace('/login?redirectTo=/applications');
      return t('signedOut');
    },
    [ownerOf, router, t],
  );

  const explainSave = useCallback(
    (error: unknown): string => {
      const texts: Partial<Record<Failure, string>> = {
        offline: t('saveFailed'),
        refused: t('saveRefused'),
        quota: t('quotaReached'),
      };
      return explain(error, texts[failureOf(error)] ?? t('saveUnavailable'));
    },
    [explain, t],
  );

  // ── Loading ────────────────────────────────────────────────
  const loadList = useCallback(async (isCurrent: () => boolean = () => true) => {
    const before = created.current.length;
    const loaded = await loadJobApplications(ownerOf());
    const items = withLocalChanges(loaded.items, created.current.slice(before), deleted.current);
    if (isCurrent()) {
      stored.current = new Map(items.map((item) => [item.id, item]));
      setAll(items);
      setLoadFailure(loaded.error ? failureOf(loaded.error) : null);
    }
    return { items, error: loaded.error };
  }, [ownerOf]);

  const load = useCallback(
    async (isCurrent: () => boolean) => {
      const [{ items, error }, summaries] = await Promise.all([
        loadList(isCurrent),
        fetchWorkspaceDocumentSummaries(),
      ]);
      if (!isCurrent()) return;
      setDocuments(summaries);
      setLoading(false);
      if (!error) return;
      // Without a stored copy the page itself says that loading failed.
      const text = explain(error, items.length > 0 ? t('loadFailed') : '');
      if (text) tell(text);
    },
    [explain, loadList, t, tell],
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

  const reload = useCallback(async () => {
    setLoading(true);
    if (ownerOf().access() !== 'open') {
      // The list of whoever is here now, once the author's deletes are written down.
      await deletes.current?.finish();
      owner.current = createWorkOwner();
    }
    await load(() => true);
  }, [load, ownerOf]);

  // ── Changing ───────────────────────────────────────────────
  const replace = useCallback(
    (next: JobApplication) => setAll((items) => items.map((item) => (item.id === next.id ? next : item))),
    [],
  );

  const forget = useCallback((id: string) => {
    deleted.current.add(id);
    stored.current.delete(id);
    setAll((items) => items.filter((item) => item.id !== id));
  }, []);

  /** `position` is where it goes in the list. */
  const addCreated = useCallback((item: JobApplication, position = 0) => {
    created.current.push(item);
    stored.current.set(item.id, item);
    setAll((items) => [...items.slice(0, position), item, ...items.slice(position)]);
  }, []);

  const update = useCallback(
    async (id: string, patch: Partial<JobApplication>): Promise<JobApplication> => {
      try {
        const { result, isLatest } = await writes.run(id, async () => {
          const updated = await updateJobApplicationItem(id, patch, ownerOf());
          if (!updated) throw new Error('No session to store it in');
          return updated;
        });
        stored.current.set(id, result);
        if (isLatest) replace(result);
        return result;
      } catch (error) {
        if (failureOf(error) === 'gone') forget(id);
        const before = stored.current.get(id);
        if (before && writes.isIdle(id)) replace(before);
        throw error;
      }
    },
    [forget, ownerOf, replace, writes],
  );

  const move = useCallback(
    async (application: JobApplication, stage: JobStatus) => {
      if (application.status === stage) return;
      const { id, company } = application;
      setAll((items) => items.map((item) => (item.id === id ? { ...item, status: stage } : item)));
      try {
        await update(id, { status: stage });
      } catch (error) {
        if (failureOf(error) === 'gone') return void tell(t('goneElsewhere', { company }));
        const actual = stored.current.get(id)?.status ?? application.status;
        tell(explain(error, t('moveFailed', { company, stage: stageLabels[actual] })));
      }
    },
    [explain, stageLabels, t, tell, update],
  );

  const create = useCallback(
    async (values: ApplicationFormValues): Promise<SaveError> => {
      try {
        addCreated(await createJobApplication(toNewApplication(values, new Date().toISOString()), ownerOf()));
        return null;
      } catch (error) {
        return explainSave(error);
      }
    },
    [addCreated, explainSave, ownerOf],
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
        if (failureOf(error) === 'gone') return t('goneElsewhere', { company: application.company });
        return explainSave(error);
      }
    },
    [explainSave, t, tell, update],
  );

  // ── Deleting ───────────────────────────────────────────────
  const onDeleteFailed = useRef<(id: string, error: unknown) => void>(() => {});
  const onUndoTooLate = useRef<(id: string) => void>(() => {});
  useEffect(() => {
    onUndoTooLate.current = (id) => tell(t('undoTooLate', { company: stored.current.get(id)?.company ?? '' }));
    onDeleteFailed.current = (id, error) => {
      // A guest's work was removed in another tab, this item with it: nothing has failed.
      if (hasLeft.current && ownerOf().access() === 'discarded') return;
      const company = stored.current.get(id)?.company ?? '';
      tell(explain(error, t('deleteFailed', { company })));
    };
  }, [explain, ownerOf, t, tell]);

  useEffect(() => {
    const news = openUndoNews((id) => current.undoneElsewhere(id));
    const current = createUndoableDeletes({
      snackbars,
      remove: (id) => deleteJobApplicationItem(id, ownerOf()),
      hold: (id) => holdApplicationDelete(id, ownerOf()),
      isStored: (id) => isApplicationStored(id, ownerOf()),
      release: (id, wasStored) => releaseApplicationDelete(id, ownerOf(), wasStored),
      onHiddenChange: setHidden,
      onDeleted: forget,
      onFailed: (id, error) => onDeleteFailed.current(id, error),
      onUndone: news.tell,
      onTooLate: (id) => onUndoTooLate.current(id),
    });
    deletes.current = current;
    hasLeft.current = false;
    const onVisibilityChange = () => (document.hidden ? current.pageHidden() : current.pageShown());
    const forgetSessionEnd = beforeSessionEnds(current.finish);
    window.addEventListener('pagehide', current.finish);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      hasLeft.current = true;
      news.close();
      window.removeEventListener('pagehide', current.finish);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      // Signing out right after leaving still waits for these.
      void current.finish().finally(forgetSessionEnd);
    };
  }, [forget, ownerOf]);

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
  const loadLatest = useCallback(async () => {
    try {
      checkAuthor(ownerOf());
    } catch (error) {
      return { items: [], error };
    }
    const loaded = await loadList();
    // What is deleted on screen may be added again.
    return { ...loaded, items: loaded.items.filter((item) => !hidden.has(item.id)) };
  }, [hidden, loadList, ownerOf]);
  const createForAuthor = useCallback((row: NewJobApplication) => createJobApplication(row, ownerOf()), [ownerOf]);
  const { importCsv, isImporting, report, closeReport } = useCsvImport({
    loadLatest,
    create: createForAuthor,
    onCreated: addCreated,
    explainSave,
    tell,
  });

  const items = useMemo(() => all.filter((item) => !hidden.has(item.id)), [all, hidden]);

  return {
    items,
    documents,
    isLoading,
    loadFailure,
    reload,
    move,
    create,
    edit,
    remove,
    importCsv,
    isImporting,
    importReport: report,
    closeImportReport: closeReport,
  };
}
