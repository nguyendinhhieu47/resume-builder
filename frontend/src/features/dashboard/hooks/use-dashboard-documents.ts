'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';

import { isBackEntry } from '@/lib/back-stack';
import { ensureSession } from '@/lib/auth/ensure-session';
import { resolveMigratedDocumentId } from '@/lib/workspace/document-moves';
import type { ImportedCvDraft } from '@/lib/cv-import';
import {
  clearWorkspaceFor,
  createWorkspaceDocument,
  fetchWorkspaceDocuments,
  type StoredDocumentRecord,
} from '@/lib/workspace-store';
import { isOnlyHere, takeRefusedDocuments } from '@/lib/workspace/new-documents';
import { createResumeFromChoice, type NewResumeChoice } from '@/lib/workspace/create-resume';
import { workPlace } from '@/lib/workspace/tab-only';
import { createWorkOwner, type WorkOwner } from '@/lib/workspace/work-owner';

import { failureReason, isSignedOut, type StoredChange } from '../lib/action-result';
import { createDocumentChanger, type ChangeResult } from '../lib/document-changer';
import { countDocuments } from '../lib/document-filter';
import { editorHref } from '../lib/document-links';
import { readServerDocument, sendChange } from '../lib/send-change';
import { newLetterContent } from '../lib/new-letter';
import { mirrorServerDocument } from '../lib/server-document';
import { withServerDocument, type SharePatch } from '../lib/sharing';
import { useNotify } from './use-notify';

interface Lists {
  /** `null` until they are loaded; the trash is once it is opened. */
  active: StoredDocumentRecord[] | null;
  trashed: StoredDocumentRecord[] | null;
  /** Those the server does not have, in both lists. */
  onlyHereIds: ReadonlySet<string>;
  /** When they were loaded: what "2 hours ago" counts from. */
  loadedAt: Date;
}

interface Outcome {
  done: string;
  /** Said when the change is stored on this device only. */
  doneHere?: string;
  failed: string;
  undo?: (id: string) => void;
}

interface OwnedChange {
  change: StoredChange;
  /** Whose list it was made in. */
  owner: WorkOwner;
}

/** Another account is here, or what a guest had was not kept. */
const isElsewhere = (owner: WorkOwner | null) => {
  const access = owner?.access();
  return access === 'other-account' || access === 'discarded';
};

/**
 * The documents of the dashboard and everything that changes them. Each action tells how it went,
 * runs once at a time, and leaves the list as it is stored.
 *
 * `onOwnerChange` is called when the list becomes that of somebody else, who signed in in another
 * tab; it must not change between renders.
 */
export function useDashboardDocuments(isTrashShown: boolean, onOwnerChange: () => void) {
  const t = useTranslations('workspace.dashboard');
  const tWorkspace = useTranslations('common.workspace');
  const tLetter = useTranslations('workspace.coverLetter');
  const locale = useLocale();
  const router = useRouter();
  const notify = useNotify();

  const [lists, setLists] = useState<Lists>({
    active: null,
    trashed: null,
    onlyHereIds: new Set(),
    loadedAt: new Date(0),
  });
  const [isLoadFailed, setLoadFailed] = useState(false);
  const [creating, setCreating] = useState<'resume' | 'letter' | null>(null);
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());
  const lastLoad = useRef(0);
  const wantsTrash = useRef(false);
  const isCreatingNow = useRef(false);
  /** Whose list is on screen. What is done in it is done for them, whoever is here by then. */
  const listOwner = useRef<WorkOwner>(null);
  const ownerOf = useCallback(() => listOwner.current ?? createWorkOwner(), []);

  /** Reads what is stored and shows it, unless a later call has started. */
  const load = useCallback(async (): Promise<StoredDocumentRecord[]> => {
    const call = ++lastLoad.current;
    const owner = createWorkOwner();
    const show = (part: Partial<Lists>) => {
      if (call !== lastLoad.current) return;
      if (isElsewhere(listOwner.current)) onOwnerChange();
      listOwner.current = owner;
      setLists((shown) => ({ ...shown, ...part, loadedAt: new Date() }));
    };
    const idsHere = (docs: StoredDocumentRecord[]) => new Set(docs.filter(isOnlyHere).map((doc) => doc.id));
    const active = await fetchWorkspaceDocuments(false);
    show({ active, onlyHereIds: idsHere(active) });
    if (!wantsTrash.current) return active;
    const trashed = await fetchWorkspaceDocuments(true);
    show({ trashed, onlyHereIds: idsHere([...active, ...trashed]) });
    return active;
  }, [onOwnerChange]);

  /** The author of the list is not here: whoever is gets their own list, or the sign-in page. */
  const leaveSignedOut = useCallback(() => {
    if (!isElsewhere(listOwner.current)) {
      clearWorkspaceFor('expired');
      router.replace('/login');
      return;
    }
    notify(t('otherAccount'));
    load().catch(() => setLoadFailed(true));
  }, [load, notify, router, t]);

  /** Reads one document, newer than the list and the local copy, and shows it in the list too. */
  const readDocument = useCallback(
    async (listedId: string): Promise<StoredDocumentRecord> => {
      const doc = await readServerDocument(listedId, ownerOf());
      const record = mirrorServerDocument(doc);
      setLists((shown) => (shown.active ? { ...shown, active: withServerDocument(shown.active, record) } : shown));
      return doc;
    },
    [ownerOf],
  );

  const changer = useRef<ReturnType<typeof createDocumentChanger<OwnedChange>>>(null);
  const change = (id: string, request: OwnedChange): Promise<ChangeResult> => {
    changer.current ??= createDocumentChanger<OwnedChange>({
      ensureSession,
      resolveId: resolveMigratedDocumentId,
      send: (sentId, { change: asked, owner }) => sendChange(sentId, asked, owner),
      load,
      onBusyChange: setBusyIds,
    });
    return changer.current(id, request);
  };

  const loadOrSay = useCallback(async () => {
    try {
      await load();
      // Not in `load`: the result of an action, with its Undo, would take its place at once.
      const refused = takeRefusedDocuments();
      if (refused.length > 0) notify(t('notSent', { count: refused.length, title: refused[0].title, place: workPlace() }));
    } catch (error) {
      if (isSignedOut(error)) leaveSignedOut();
      else setLoadFailed(true);
    }
  }, [load, leaveSignedOut, notify, t]);

  // Ahead of the first load, which brings the trash too when the page opens with it.
  useEffect(() => {
    if (!isTrashShown || wantsTrash.current) return;
    const frame = requestAnimationFrame(() => {
      wantsTrash.current = true;
      if (lastLoad.current > 0) void loadOrSay();
    });
    return () => cancelAnimationFrame(frame);
  }, [isTrashShown, loadOrSay]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => void loadOrSay());
    // What was made without a connection is sent with the list.
    const onOnline = () => void loadOrSay();
    window.addEventListener('online', onOnline);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('online', onOnline);
    };
  }, [loadOrSay]);

  const failureText = (error: unknown, fallback: string): string => {
    if (isSignedOut(error)) return t('otherAccount');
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
    { done, doneHere = done, failed, undo }: Outcome,
    owner = ownerOf(),
  ): Promise<boolean> => {
    const result = await change(id, { change: request, owner });
    if (result.status === 'done') {
      notify(result.isSent ? done : doneHere, undo ? { label: t('undo'), onAction: () => undo(result.id) } : undefined);
    } else if (result.status === 'signed-out') leaveSignedOut();
    else if (result.status === 'busy') notify(t('documentBusy'));
    else notifyFailure(result.error, failed);
    return result.status === 'done';
  };

  const restore = (id: string, owner?: WorkOwner) =>
    changeAndSay(
      id,
      { type: 'restore' },
      { done: t('restoreDone'), doneHere: t('restoreDoneHere', { place: workPlace() }), failed: t('restoreFailed') },
      owner,
    );

  const trash = (id: string) => {
    const owner = ownerOf();
    const undo = (storedId: string) => void restore(storedId, owner);
    return changeAndSay(id, { type: 'trash' }, { done: t('trashDone'), failed: t('trashFailed'), undo }, owner);
  };

  const duplicate = (id: string) =>
    changeAndSay(
      id,
      { type: 'duplicate' },
      { done: t('duplicateDone'), doneHere: t('duplicateDoneHere', { place: workPlace() }), failed: t('duplicateFailed') },
    );

  const rename = (id: string, title: string) =>
    changeAndSay(
      id,
      { type: 'rename', title },
      { done: t('renameDone'), doneHere: t('renameDoneHere', { place: workPlace() }), failed: t('renameFailed') },
    );

  /**
   * Returns the stored document, or `null` when the session is over and the list is being left. The
   * dialog shows an error itself, so this throws one with a translated message.
   */
  const updateSharing = async (
    listedId: string,
    patch: SharePatch,
  ): Promise<StoredDocumentRecord | null> => {
    const result = await change(listedId, { change: { type: 'share', ...patch }, owner: ownerOf() });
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
   * on its way. Errors are the caller's to show, unless the page is being left. Returns `false`
   * when another one is being created.
   */
  const create = async (
    kind: 'resume' | 'letter',
    make: (owner: WorkOwner) => Promise<StoredDocumentRecord>,
    done: string,
  ): Promise<boolean> => {
    if (isCreatingNow.current) return false;
    isCreatingNow.current = true;
    setCreating(kind);
    try {
      const doc = await make(ownerOf());
      notify(done);
      // Back from the editor leads to the page, not to the dialog that was open on it.
      if (isBackEntry(window.history.state)) router.replace(editorHref(doc));
      else router.push(editorHref(doc));
    } catch (error) {
      isCreatingNow.current = false;
      setCreating(null);
      const isGone = isSignedOut(error);
      if (isGone) leaveSignedOut();
      if (!isGone || isElsewhere(listOwner.current)) throw error;
    }
    return true;
  };

  const active = lists.active ?? [];

  /** Returns why nothing was created, for the dialog to show, or `null`. */
  const createResume = async (choice: NewResumeChoice): Promise<string | null> => {
    try {
      await create(
        'resume',
        (owner) => {
          const resumeCount = countDocuments(active).resume;
          return createResumeFromChoice(choice, { uiLocale: locale, blankTitle: t('blankResumeTitle'), resumeCount }, owner);
        },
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
    const person = resume?.content && 'personalInfo' in resume.content ? resume.content.personalInfo : undefined;
    const make = async (owner: WorkOwner) => {
      // Before the link to the résumé, whose id this can change.
      await ensureSession();
      return createWorkspaceDocument(
        {
          docType: 'cover_letter',
          title: `${t('defaultCoverLetterTitle')} (${countDocuments(active).cover_letter + 1})`,
          templateId: resume?.templateId || 'harvard-ats-clean',
          linkedResumeId: resume ? resolveMigratedDocumentId(resume.id) : null,
          designConfig: resume?.designConfig,
          content: newLetterContent(person, tLetter, locale),
        },
        owner,
      );
    };
    try {
      await create('letter', make, t('createLetterDone'));
    } catch (error) {
      notifyFailure(error, t('createLetterFailed'));
    }
  };

  /** Throws an error with a translated message, which the dialog shows. */
  const importResume = async (draft: ImportedCvDraft, title: string): Promise<void> => {
    const make = (owner: WorkOwner) =>
      createWorkspaceDocument(
        {
          docType: 'resume',
          title: title.trim() || draft.title,
          templateId: draft.templateId || 'harvard-ats-clean',
          designConfig: draft.designConfig,
          content: draft.content,
        },
        owner,
      );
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
    readDocument,
    createResume,
    createLetter,
    importResume,
    leaveSignedOut,
  };
}

export type DashboardDocuments = ReturnType<typeof useDashboardDocuments>;
