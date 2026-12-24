'use client';

/** Opens a letter, keeps the edited copy, and saves it by itself. */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';
import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import { ApiError } from '@/lib/api-client';
import { subscribeAuthBroadcast } from '@/lib/auth/client-session';
import { resolveMigratedDocumentId } from '@/lib/auth/ensure-session';
import {
  clearAllWorkspaceClientData,
  createDefaultCoverLetterContent,
  createWorkspaceDocument,
  fetchWorkspaceDocumentById,
  toCoverLetterDetail,
  updateWorkspaceDocument,
  type StoredDocumentRecord,
} from '@/lib/workspace-store';

import { completeContent, DEFAULT_LETTER_DESIGN, withContent } from '../lib/letter-content';
import { letterOf, pickStoredOrDraft, type LetterDraft } from '../lib/letter-draft';
import { clearLetterDraft, readLetterDraft, writeLetterDraft } from '../lib/letter-draft-store';
import { createLetterSaver, type LetterSaver } from '../lib/letter-persistence';

/** Browsers refuse a keepalive request with a larger body. */
const KEEPALIVE_LIMIT = 60_000;

/** One opened letter. */
interface LetterSession {
  /** The id in the URL and of the browser's draft; none for a letter that is not a document. */
  documentId: string | undefined;
  letter: CoverLetterDetail;
  /** The document's `updatedAt` when it was last read or saved. */
  basedOn: string | undefined;
  saver: LetterSaver<CoverLetterDetail>;
  /** Whether the browser holds the current text. */
  isDraftKept: boolean;
  /** Whether the user knows that saving fails. */
  isErrorTold: boolean;
  /** False once another letter or page has taken over; saving may still finish. */
  isOpen: boolean;
  snackbarIds: string[];
}

export type LetterSaveState = 'new' | 'saving' | 'saved' | 'error';

type View =
  | { phase: 'loading' }
  /** `draft`: a copy this browser still has. */
  | { phase: 'missing'; draft: LetterDraft | null }
  | { phase: 'ready'; key: number; letter: CoverLetterDetail };

function newLetter(title: string): CoverLetterDetail {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    docType: 'cover_letter',
    title,
    slug: 'cover-letter',
    templateId: 'harvard-ats-clean',
    designConfig: DEFAULT_LETTER_DESIGN,
    content: createDefaultCoverLetterContent(),
    isPublic: false,
    createdAt: now,
    updatedAt: now,
  };
}

async function createDocument(letter: CoverLetterDetail): Promise<StoredDocumentRecord> {
  const create = (linkedResumeId?: string | null) =>
    createWorkspaceDocument({
      docType: 'cover_letter',
      title: letter.title,
      templateId: letter.templateId,
      linkedResumeId,
      designConfig: letter.designConfig,
      content: letter.content,
    });
  try {
    return await create(letter.linkedResumeId);
  } catch (error) {
    // The CV was deleted: the letter matters more than the link to it.
    if (letter.linkedResumeId && error instanceof ApiError && error.status === 404) return create();
    throw error;
  }
}

function updateDocument(id: string, letter: CoverLetterDetail, { keepalive }: { keepalive: boolean }) {
  const patch = {
    // The server refuses the whole patch when the title is blank.
    ...(letter.title.trim() ? { title: letter.title } : null),
    designConfig: letter.designConfig,
    content: letter.content,
  };
  const fits = () => new TextEncoder().encode(JSON.stringify(patch)).length <= KEEPALIVE_LIMIT;
  return updateWorkspaceDocument(id, patch, { keepalive: keepalive && fits() });
}

const complete = (letter: CoverLetterDetail) => withContent(letter, completeContent(letter.content));

/** Shallow, so that nothing remounts, the caret stays, and it works offline. */
function replaceUrlId(id: string) {
  const url = new URL(window.location.href);
  url.searchParams.set('id', id);
  window.history.replaceState(window.history.state, '', url);
}

function errorMessageKey(error: unknown) {
  if (error instanceof ApiError && error.code === 'GUEST_QUOTA_EXCEEDED') return 'saveErrorQuota';
  if (error instanceof ApiError && error.status === 401) return 'saveErrorSession';
  return 'saveErrorOther';
}

export function useCoverLetter() {
  const router = useRouter();
  const t = useTranslations('workspace.coverLetter');
  const urlId = useSearchParams().get('id') ?? undefined;
  const session = useRef<LetterSession | null>(null);
  const loadCount = useRef(0);
  const openCount = useRef(0);
  const [view, setView] = useState<View>({ phase: 'loading' });
  const [saveState, setSaveState] = useState<LetterSaveState>('new');
  const [attempt, setAttempt] = useState(0);

  /** With `undo` it goes away together with the letter it belongs to. */
  const notify = useCallback(
    (text: string, undo?: { label: string; onAction: () => void }) => {
      const id = snackbars.add({
        text,
        closeLabel: t('close'),
        actionLabel: undo?.label,
        onAction: undo?.onAction,
      });
      if (undo) session.current?.snackbarIds.push(id);
    },
    [t],
  );

  const open = useCallback(
    (
      letter: CoverLetterDetail,
      { documentId, savedId, isUnsaved }: { documentId?: string; savedId?: string; isUnsaved: boolean },
    ) => {
      const opened: LetterSession = {
        documentId,
        letter,
        basedOn: savedId && letter.updatedAt,
        isDraftKept: true,
        isErrorTold: false,
        isOpen: true,
        snackbarIds: [],
        saver: createLetterSaver<CoverLetterDetail, StoredDocumentRecord>({
          documentId: savedId,
          create: createDocument,
          update: updateDocument,
          isGone: (error) => error instanceof ApiError && error.status === 404,
          onStatus: (status, error) => {
            if (!opened.isOpen) return;
            setSaveState(status);
            if (status === 'saved') opened.isErrorTold = false;
            if (status !== 'error' || opened.isErrorTold) return;
            opened.isErrorTold = true;
            notify(t(opened.isDraftKept ? errorMessageKey(error) : 'saveErrorNotKept'));
          },
          onSaved: (record, { isLatest }) => {
            opened.basedOn = record.updatedAt;
            // After closing, a draft that is no longer this text was signed out or typed over.
            const isDraftOurs =
              opened.isOpen ||
              readLetterDraft(opened.documentId)?.updatedAt === opened.letter.updatedAt;
            if (record.id !== opened.documentId) {
              const previousId = opened.documentId;
              opened.documentId = record.id;
              opened.letter = { ...opened.letter, id: record.id, slug: record.slug, createdAt: record.createdAt };
              if (opened.isOpen) {
                const saved = opened.letter;
                setView((now) => (now.phase === 'ready' ? { ...now, letter: saved } : now));
                replaceUrlId(record.id);
              }
              if (isDraftOurs) clearLetterDraft(previousId);
            }
            if (!isDraftOurs) return;
            opened.isDraftKept = writeLetterDraft(opened.letter, record.id, {
              pending: !isLatest,
              savedAt: isLatest ? record.updatedAt : undefined,
              basedOn: record.updatedAt,
            });
          },
        }),
      };
      session.current = opened;
      setView({ phase: 'ready', key: ++openCount.current, letter });
      setSaveState(documentId ? 'saved' : 'new');
      if (isUnsaved) opened.saver.edit(letter);
    },
    [notify, t],
  );

  /**
   * Also cancels a load that is still on its way. What is unsaved is still sent; the letter just
   * stops touching the page.
   */
  const close = useCallback(() => {
    loadCount.current++;
    const closing = session.current;
    if (!closing) return;
    session.current = null;
    closing.isOpen = false;
    closing.snackbarIds.forEach((id) => snackbars.close(id));
    closing.saver.flush();
  }, []);

  useEffect(() => {
    // The URL has just gained the id of the letter that is open.
    if (session.current && session.current.documentId === urlId) return;
    close();
    const load = loadCount.current;
    const isCurrent = () => load === loadCount.current;

    void (async () => {
      await null;
      if (!isCurrent()) return;
      if (!urlId) {
        const draft = readLetterDraft(undefined);
        open(draft ? complete(letterOf(draft)) : newLetter(t('defaultTitle')), { isUnsaved: draft?.pending === true });
        return;
      }
      setView({ phase: 'loading' });
      const movedId = resolveMigratedDocumentId(urlId);
      const stored = await fetchWorkspaceDocumentById(movedId);
      if (!isCurrent()) return;
      const draft = readLetterDraft(urlId);
      if (stored) {
        // A CV must never be opened, and then saved, as a letter.
        if (stored.docType === 'resume') return setView({ phase: 'missing', draft: null });
        if (movedId !== urlId) replaceUrlId(movedId);
        const { letter, isRecovered } = pickStoredOrDraft(
          toCoverLetterDetail(stored),
          draft && { ...draft, id: stored.id },
        );
        open(complete(letter), { documentId: stored.id, savedId: stored.id, isUnsaved: isRecovered });
        if (isRecovered) notify(t('recovered'));
      } else if (draft?.pending) {
        open(complete(letterOf(draft)), { documentId: urlId, savedId: urlId, isUnsaved: true });
        notify(t('recovered'));
      } else {
        setView({ phase: 'missing', draft });
      }
    })();
  }, [urlId, attempt, close, open, notify, t]);

  useEffect(() => {
    const flush = () => session.current?.saver.flush({ keepalive: true });
    const onVisibility = () => document.visibilityState === 'hidden' && flush();
    const onOnline = () => session.current?.saver.saveAgain();
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      const now = session.current;
      if (now && !now.isDraftKept && now.saver.hasUnsaved()) event.preventDefault();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    window.addEventListener('online', onOnline);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('beforeunload', onBeforeUnload);
      close();
    };
  }, [close]);

  useEffect(
    () =>
      subscribeAuthBroadcast((kind) => {
        if (kind !== 'login') {
          // Signed out in another tab: nothing may be written back to this browser.
          session.current?.saver.stop();
          close();
        }
        clearAllWorkspaceClientData();
        if (kind === 'login') return;
        router.replace(kind === 'logout' ? '/login' : '/dashboard');
        router.refresh();
      }),
    [router, close],
  );

  const change = useCallback((updater: (letter: CoverLetterDetail) => CoverLetterDetail) => {
    const now = session.current;
    if (!now) return;
    const letter = { ...updater(now.letter), updatedAt: new Date().toISOString() };
    now.letter = letter;
    now.isDraftKept = writeLetterDraft(letter, now.documentId, {
      pending: true,
      basedOn: now.basedOn,
    });
    now.saver.edit(letter);
    setView((view) => (view.phase === 'ready' ? { ...view, letter } : view));
  }, []);

  /** The open letter as it is now, also inside a callback of an older render. */
  const current = useCallback(() => session.current, []);

  const retrySave = useCallback(() => {
    if (session.current) session.current.isErrorTold = false;
    session.current?.saver.retry();
  }, []);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);

  /** The document is gone, so the browser's copy becomes a new one. */
  const openDraft = useCallback(
    (draft: LetterDraft) => open(complete(letterOf(draft)), { documentId: urlId, isUnsaved: true }),
    [open, urlId],
  );

  return { view, saveState, change, current, notify, retrySave, reload, openDraft };
}

export type CoverLetterEditor = ReturnType<typeof useCoverLetter>;
