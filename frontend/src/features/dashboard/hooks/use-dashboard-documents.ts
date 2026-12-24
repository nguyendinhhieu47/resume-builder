'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';

import { apiClient } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { resolveMigratedDocumentId } from '@/lib/workspace/document-moves';
import type { ImportedCvDraft } from '@/lib/cv-import';
import {
  clearAllWorkspaceClientData,
  createDefaultCoverLetterContent,
  createWorkspaceDocument,
  duplicateWorkspaceDocument,
  fetchWorkspaceDocuments,
  hasActiveClientSession,
  restoreWorkspaceDocument,
  softDeleteWorkspaceDocument,
  updateWorkspaceDocument,
  type StoredDocumentRecord,
} from '@/lib/workspace-store';
import { createResumeFromChoice, type NewResumeChoice } from '@/lib/workspace/create-resume';

import { failureReason, isSignedOut, type StoredChange } from '../lib/action-result';
import { createDocumentChanger, type ChangeResult } from '../lib/document-changer';
import { countDocuments } from '../lib/document-filter';
import { editorHref } from '../lib/document-links';
import { mirrorServerDocument } from '../lib/server-document';
import { sendSharing, withServerDocument, type SharePatch } from '../lib/sharing';
import { useNotify } from './use-notify';

interface Lists {
  /** `null` until they are loaded. */
  active: StoredDocumentRecord[] | null;
  trashed: StoredDocumentRecord[] | null;
  /** When they were loaded: what "2 hours ago" counts from. */
  loadedAt: Date;
}

interface Outcome {
  done: string;
  failed: string;
  undo?: (id: string) => void;
}

/** Asks the repository for a change. */
function sendChange(id: string, change: StoredChange): Promise<unknown> {
  switch (change.type) {
    case 'trash':
      return softDeleteWorkspaceDocument(id);
    case 'restore':
      return restoreWorkspaceDocument(id);
    case 'duplicate':
      return duplicateWorkspaceDocument(id);
    case 'rename':
      return updateWorkspaceDocument(id, { title: change.title });
    case 'share':
      // Not through the repository, which keeps a change to itself when the server does not answer.
      return sendSharing(change, {
        hasSession: hasActiveClientSession,
        patch: (body) =>
          apiClient<StoredDocumentRecord>(`/documents/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
        mirror: mirrorServerDocument,
      });
  }
}

/**
 * The documents of the dashboard and everything that changes them. Each action tells how it went,
 * runs once at a time, and leaves the list as it is stored.
 */
export function useDashboardDocuments() {
  const t = useTranslations('workspace.dashboard');
  const tWorkspace = useTranslations('common.workspace');
  const locale = useLocale();
  const router = useRouter();
  const notify = useNotify();

  const [lists, setLists] = useState<Lists>({ active: null, trashed: null, loadedAt: new Date(0) });
  const [isLoadFailed, setLoadFailed] = useState(false);
  const [creating, setCreating] = useState<'resume' | 'letter' | null>(null);
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());
  const lastLoad = useRef(0);
  const isCreatingNow = useRef(false);

  const leaveSignedOut = useCallback(() => {
    clearAllWorkspaceClientData();
    router.replace('/login');
  }, [router]);

  /** Reads what is stored and shows it, unless a later call has started. */
  const load = useCallback(async (): Promise<StoredDocumentRecord[]> => {
    const call = ++lastLoad.current;
    const show = (part: Partial<Lists>) => {
      if (call === lastLoad.current) setLists((shown) => ({ ...shown, ...part, loadedAt: new Date() }));
    };
    const active = await fetchWorkspaceDocuments(false);
    show({ active });
    show({ trashed: await fetchWorkspaceDocuments(true) });
    return active;
  }, []);

  /** A document read on its own, newer than the list and the local copy. */
  const showServerDocument = useCallback((doc: StoredDocumentRecord) => {
    const record = mirrorServerDocument(doc);
    setLists((shown) => (shown.active ? { ...shown, active: withServerDocument(shown.active, record) } : shown));
  }, []);

  const changer = useRef<ReturnType<typeof createDocumentChanger>>(null);
  const change = (id: string, request: StoredChange): Promise<ChangeResult> => {
    changer.current ??= createDocumentChanger({
      ensureSession,
      resolveId: resolveMigratedDocumentId,
      send: sendChange,
      load,
      onBusyChange: setBusyIds,
    });
    return changer.current(id, request);
  };

  const loadOrSay = useCallback(async () => {
    try {
      await load();
    } catch (error) {
      if (isSignedOut(error)) leaveSignedOut();
      else setLoadFailed(true);
    }
  }, [load, leaveSignedOut]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => void loadOrSay());
    return () => cancelAnimationFrame(frame);
  }, [loadOrSay]);

  const failureText = (error: unknown, fallback: string): string => {
    const reason = failureReason(error);
    if (reason === 'guest-full') return t('guestFull');
    return reason === 'guest-share' ? t('shareNeedsAccount') : fallback;
  };

  const notifyFailure = (error: unknown, fallback: string) => {
    const needsAccount = failureReason(error) !== 'other';
    notify(
      failureText(error, fallback),
      needsAccount
        ? { label: tWorkspace('saveGuestAccount'), onAction: () => router.push('/register') }
        : undefined,
    );
  };

  /** Changes a document and says how it went. Returns whether the change is stored. */
  const changeAndSay = async (
    id: string,
    request: StoredChange,
    { done, failed, undo }: Outcome,
  ): Promise<boolean> => {
    const result = await change(id, request);
    if (result.status === 'done') {
      notify(done, undo ? { label: t('undo'), onAction: () => undo(result.id) } : undefined);
    } else if (result.status === 'signed-out') leaveSignedOut();
    else if (result.status === 'busy') notify(t('documentBusy'));
    else notifyFailure(result.error, failed);
    return result.status === 'done';
  };

  const restore = (id: string) =>
    changeAndSay(id, { type: 'restore' }, { done: t('restoreDone'), failed: t('restoreFailed') });

  const trash = (id: string) =>
    changeAndSay(
      id,
      { type: 'trash' },
      { done: t('trashDone'), failed: t('trashFailed'), undo: (storedId) => void restore(storedId) },
    );

  const duplicate = (id: string) =>
    changeAndSay(id, { type: 'duplicate' }, { done: t('duplicateDone'), failed: t('duplicateFailed') });

  const rename = (id: string, title: string) =>
    changeAndSay(id, { type: 'rename', title }, { done: t('renameDone'), failed: t('renameFailed') });

  /**
   * Returns the stored document, or `null` when the session is over and the page is being left. The
   * dialog shows an error itself, so this throws one with a translated message.
   */
  const updateSharing = async (
    listedId: string,
    patch: SharePatch,
  ): Promise<StoredDocumentRecord | null> => {
    const result = await change(listedId, { type: 'share', ...patch });
    if (result.status === 'signed-out') {
      leaveSignedOut();
      return null;
    }
    if (result.status === 'busy') throw new Error(t('documentBusy'));
    const doc = result.status === 'done' ? result.active.find((item) => item.id === result.id) : undefined;
    if (doc) return doc;
    const cause = result.status === 'failed' ? result.error : undefined;
    throw new Error(failureText(cause, t('shareFailed')), { cause });
  };

  /**
   * Creates one document and opens it. After a success nothing else can be created: the editor is
   * on its way. Errors other than a sign-out are the caller's to show. Returns `false` when another
   * one is being created.
   */
  const create = async (
    kind: 'resume' | 'letter',
    make: () => Promise<StoredDocumentRecord>,
    done: string,
  ): Promise<boolean> => {
    if (isCreatingNow.current) return false;
    isCreatingNow.current = true;
    setCreating(kind);
    try {
      const doc = await make();
      notify(done);
      router.push(editorHref(doc));
    } catch (error) {
      isCreatingNow.current = false;
      setCreating(null);
      if (!isSignedOut(error)) throw error;
      leaveSignedOut();
    }
    return true;
  };

  const active = lists.active ?? [];

  /** Returns why nothing was created, for the dialog to show, or `null`. */
  const createResume = async (choice: NewResumeChoice): Promise<string | null> => {
    try {
      await create(
        'resume',
        () =>
          createResumeFromChoice(choice, {
            uiLocale: locale,
            blankTitle: t('blankResumeTitle'),
            resumeCount: countDocuments(active).resume,
          }),
        t('createResumeDone'),
      );
    } catch (error) {
      notifyFailure(error, t('createResumeFailed'));
      return failureText(error, t('createResumeFailed'));
    }
    return null;
  };

  const createLetter = async (): Promise<void> => {
    const resume = active.find((doc) => doc.docType === 'resume');
    const make = async () => {
      // Before the link to the résumé, whose id this can change.
      await ensureSession();
      return createWorkspaceDocument({
        docType: 'cover_letter',
        title: `${t('defaultCoverLetterTitle')} (${countDocuments(active).cover_letter + 1})`,
        templateId: resume?.templateId || 'harvard-ats-clean',
        linkedResumeId: resume ? resolveMigratedDocumentId(resume.id) : null,
        designConfig: resume?.designConfig,
        content: createDefaultCoverLetterContent(),
      });
    };
    try {
      await create('letter', make, t('createLetterDone'));
    } catch (error) {
      notifyFailure(error, t('createLetterFailed'));
    }
  };

  /** Throws an error with a translated message, which the dialog shows. */
  const importResume = async (draft: ImportedCvDraft, title: string): Promise<void> => {
    const make = () =>
      createWorkspaceDocument({
        docType: 'resume',
        title: title.trim() || draft.title,
        templateId: draft.templateId || 'harvard-ats-clean',
        designConfig: draft.designConfig,
        content: draft.content,
      });
    let isStarted: boolean;
    try {
      isStarted = await create('resume', make, t('importDone'));
    } catch (error) {
      throw new Error(failureText(error, t('importErrorGeneric')));
    }
    if (!isStarted) throw new Error(t('importErrorGeneric'));
  };

  return {
    ...lists,
    /** Documents with a change on its way: until it is through, no other can start. */
    busyIds,
    isLoadFailed,
    creating,
    retryLoad() {
      setLoadFailed(false);
      void loadOrSay();
    },
    trash,
    restore,
    duplicate,
    rename,
    updateSharing,
    showServerDocument,
    createResume,
    createLetter,
    importResume,
    leaveSignedOut,
  };
}

export type DashboardDocuments = ReturnType<typeof useDashboardDocuments>;
