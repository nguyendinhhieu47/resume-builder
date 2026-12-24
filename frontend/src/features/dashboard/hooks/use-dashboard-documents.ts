'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';

import { ensureSession, resolveMigratedDocumentId } from '@/lib/auth/ensure-session';
import type { ImportedCvDraft } from '@/lib/cv-import';
import {
  clearAllWorkspaceClientData,
  createDefaultCoverLetterContent,
  createWorkspaceDocument,
  duplicateWorkspaceDocument,
  fetchWorkspaceDocuments,
  restoreWorkspaceDocument,
  softDeleteWorkspaceDocument,
  updateWorkspaceDocument,
  type StoredDocumentRecord,
} from '@/lib/workspace-store';
import { createResumeFromChoice, type NewResumeChoice } from '@/lib/workspace/create-resume';

import { failureReason, isSignedOut, isStored } from '../lib/action-result';
import { countDocuments } from '../lib/document-filter';
import { editorHref } from '../lib/document-links';
import { useNotify } from './use-notify';

interface Lists {
  /** `null` until they are loaded. */
  active: StoredDocumentRecord[] | null;
  trashed: StoredDocumentRecord[] | null;
  /** When they were loaded: what "2 hours ago" counts from. */
  loadedAt: Date;
}

interface Change {
  /** Sends the change; gets the id the server knows. */
  send: (id: string) => Promise<unknown>;
  /** Whether the documents loaded afterwards show it. */
  isDone: (active: StoredDocumentRecord[], id: string, sent: unknown) => boolean;
  done: string;
  failed: string;
  undo?: (id: string) => void;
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
  const lastLoad = useRef(0);
  const isCreatingNow = useRef(false);
  const changing = useRef(new Set<string>());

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

  /** Returns whether the change is stored. */
  const change = async (listedId: string, { send, isDone, done, failed, undo }: Change): Promise<boolean> => {
    if (changing.current.has(listedId)) return false;
    changing.current.add(listedId);
    try {
      // A guest's first change gives the documents of this browser new ids on the server.
      await ensureSession();
      const id = resolveMigratedDocumentId(listedId);
      let sent: unknown;
      let failure: unknown;
      try {
        sent = await send(id);
      } catch (error) {
        if (isSignedOut(error)) throw error;
        failure = error;
      }
      const active = await load();
      if (failure || !isDone(active, id, sent)) {
        notifyFailure(failure, failed);
        return false;
      }
      notify(done, undo ? { label: t('undo'), onAction: () => undo(id) } : undefined);
      return true;
    } catch (error) {
      if (isSignedOut(error)) leaveSignedOut();
      else notifyFailure(error, failed);
      return false;
    } finally {
      changing.current.delete(listedId);
    }
  };

  const restore = (id: string) =>
    change(id, {
      send: restoreWorkspaceDocument,
      isDone: (active, storedId) => isStored({ type: 'restore', id: storedId }, active),
      done: t('restoreDone'),
      failed: t('restoreFailed'),
    });

  const trash = (id: string) =>
    change(id, {
      send: softDeleteWorkspaceDocument,
      isDone: (active, storedId) => isStored({ type: 'trash', id: storedId }, active),
      done: t('trashDone'),
      failed: t('trashFailed'),
      undo: (storedId) => void restore(storedId),
    });

  const duplicate = (id: string) =>
    change(id, {
      send: duplicateWorkspaceDocument,
      isDone: (active, _, copy) =>
        Boolean(copy) && active.some((doc) => doc.id === (copy as StoredDocumentRecord).id),
      done: t('duplicateDone'),
      failed: t('duplicateFailed'),
    });

  const rename = (id: string, title: string) =>
    change(id, {
      send: (storedId) => updateWorkspaceDocument(storedId, { title }),
      isDone: (active, storedId) => isStored({ type: 'rename', id: storedId, title }, active),
      done: t('renameDone'),
      failed: t('renameFailed'),
    });

  /**
   * Returns the stored document, or `null` when the session is over and the page is being left. The
   * dialog shows an error itself, so this throws one with a translated message.
   */
  const updateSharing = async (
    listedId: string,
    patch: { isPublic: boolean; sharePassword?: string },
  ): Promise<StoredDocumentRecord | null> => {
    try {
      await ensureSession();
      const id = resolveMigratedDocumentId(listedId);
      await updateWorkspaceDocument(id, patch);
      const active = await load();
      const doc = active.find((item) => item.id === id);
      if (doc && isStored({ type: 'share', id, isPublic: patch.isPublic }, active)) return doc;
    } catch (error) {
      if (isSignedOut(error)) {
        leaveSignedOut();
        return null;
      }
      throw new Error(failureText(error, t('shareFailed')));
    }
    throw new Error(t('shareFailed'));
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

  const createResume = async (choice: NewResumeChoice): Promise<void> => {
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
    }
  };

  const createLetter = async (): Promise<void> => {
    const resume = active.find((doc) => doc.docType === 'resume');
    const make = async () => {
      // Before the link to the résumé: see `change`.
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
    createResume,
    createLetter,
    importResume,
  };
}

export type DashboardDocuments = ReturnType<typeof useDashboardDocuments>;
