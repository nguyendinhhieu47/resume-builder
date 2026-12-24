'use client';

/** Opens a letter, keeps the edited copy, and saves it by itself. */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';
import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import { subscribeAuthBroadcast } from '@/lib/auth/client-session';
import { resolveMigratedDocumentId } from '@/lib/auth/ensure-session';
import {
  clearAllWorkspaceClientData,
  createDefaultCoverLetterContent,
  fetchWorkspaceDocumentById,
  getWorkspaceScope,
  toCoverLetterDetail,
  hasRegisteredSession,
  type StoredDocumentRecord,
} from '@/lib/workspace-store';
import { createWorkOwner, type WorkOwner } from '@/lib/workspace/work-owner';

import { completeContent, DEFAULT_LETTER_DESIGN, withContent } from '../lib/letter-content';
import { letterOf, pickStoredOrDraft, type LetterDraft } from '../lib/letter-draft';
import { clearLetterDraft, readLetterDraft, writeLetterDraft } from '../lib/letter-draft-store';
import { downloadCoverLetterPdf, exportCoverLetterWord } from '../lib/export-cover-letter';
import { createLetterSaver, type LetterSaver } from '../lib/letter-persistence';
import { createLetterRequests, saveProblemOf, type SaveProblem } from '../lib/letter-requests';

/** One opened letter. */
interface LetterSession {
  /** The id in the URL and of the browser's draft; none for a letter that is not a document. */
  documentId: string | undefined;
  letter: CoverLetterDetail;
  /** Whose letter it is: only they may save it, and its draft stays with them. */
  owner: WorkOwner;
  /** The document's `updatedAt` when it was last read or saved. */
  basedOn: string | undefined;
  saver: LetterSaver<CoverLetterDetail>;
  /** Whether the browser holds the current text. */
  isDraftKept: boolean;
  /** The save problem the user was told about. */
  toldProblem: SaveProblem | null;
  /** The snackbar that said it. */
  problemId?: string;
  /** On the way to the sign-in page, which needs no reminder. */
  isSigningIn: boolean;
  /** False once another letter or page has taken over; saving may still finish. */
  isOpen: boolean;
  snackbarIds: string[];
}

export type LetterSaveState = 'new' | 'saving' | 'saved' | SaveProblem;

type View =
  | { phase: 'loading' }
  /** `draft`: a copy this browser still has. */
  | { phase: 'missing'; draft: LetterDraft | null; signInHref?: string }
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

/** A guest's drafts are removed from this browser once an account is signed in. */
const isTextKept = ({ isDraftKept, owner }: LetterSession) =>
  isDraftKept && !(owner.isGuest && owner.access() === 'other-account');

/** Keeps the unsaved text in this browser. */
function keepDraft(of: LetterSession) {
  of.isDraftKept = writeLetterDraft(of.owner.scope(), of.letter, of.documentId, {
    pending: true,
    basedOn: of.basedOn,
  });
}

const complete = (letter: CoverLetterDetail) => withContent(letter, completeContent(letter.content));

/** Shallow, so that nothing remounts, the caret stays, and it works offline. */
function replaceUrlId(id: string) {
  const url = new URL(window.location.href);
  url.searchParams.set('id', id);
  // With its own state in it, Next.js takes the entry for one of its own and `useSearchParams`
  // keeps the old id.
  window.history.replaceState(null, '', url);
}

const letterHref = (documentId: string | undefined) =>
  documentId ? `/cover-letter-builder?id=${encodeURIComponent(documentId)}` : '/cover-letter-builder';
const signInHref = (documentId: string | undefined) =>
  `/login?redirectTo=${encodeURIComponent(letterHref(documentId))}`;

const PROBLEM_KEYS = {
  'signed-out': 'saveErrorSession',
  'other-account': 'saveErrorAccount',
  quota: 'saveErrorQuota',
  failed: 'saveErrorOther',
} as const;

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

  /** With an action it goes away together with the open letter, which the action changes. */
  const notify = useCallback(
    (text: string, action?: { label: string; onAction: () => void }) => {
      const id = snackbars.add({
        text,
        closeLabel: t('close'),
        actionLabel: action?.label,
        onAction: action?.onAction,
      });
      if (action) session.current?.snackbarIds.push(id);
    },
    [t],
  );

  /** To the sign-in page and back to this letter. */
  const signIn = useCallback(
    (from: LetterSession) => {
      from.isSigningIn = true;
      // The page someone left for may have cleared this browser on the same ended session.
      keepDraft(from);
      router.push(signInHref(from.documentId));
    },
    [router],
  );

  /** A file of the letter for someone whose text cannot be saved. */
  const rescue = useCallback((from: LetterSession) => {
    // The PDF engine may have to be fetched first; the Word file never does.
    downloadCoverLetterPdf(from.letter).catch(() => exportCoverLetterWord(from.letter));
  }, []);

  /** Says once why the letter is not saved, with what can be done about it; also after it closed. */
  const tellProblem = useCallback(
    (from: LetterSession, problem: SaveProblem) => {
      if (from.toldProblem === problem || from.isSigningIn) return;
      from.toldProblem = problem;
      const download = { actionLabel: t('downloadPdf'), onAction: () => rescue(from) };
      const openAgain = {
        actionLabel: t('openLetter'),
        onAction: () => {
          keepDraft(from);
          router.push(letterHref(from.documentId));
        },
      };
      const action = () => {
        if (!from.isDraftKept || problem === 'other-account') return download;
        if (problem === 'signed-out') return { actionLabel: t('signIn'), onAction: () => signIn(from) };
        if (!from.isOpen) return openAgain;
        return problem === 'quota' ? download : null;
      };
      if (from.problemId) snackbars.close(from.problemId);
      from.problemId = snackbars.add({
        text: t(from.isDraftKept || problem === 'other-account' ? PROBLEM_KEYS[problem] : 'saveErrorNotKept'),
        closeLabel: t('close'),
        ...action(),
      });
      if (from.isOpen) from.snackbarIds.push(from.problemId);
    },
    [router, t, rescue, signIn],
  );

  const open = useCallback(
    (
      letter: CoverLetterDetail,
      { documentId, savedId, isUnsaved }: { documentId?: string; savedId?: string; isUnsaved: boolean },
    ) => {
      const owner = createWorkOwner();
      const opened: LetterSession = {
        documentId,
        letter,
        owner,
        basedOn: savedId && letter.updatedAt,
        isDraftKept: true,
        toldProblem: null,
        isSigningIn: false,
        isOpen: true,
        snackbarIds: [],
        saver: createLetterSaver<CoverLetterDetail, StoredDocumentRecord>({
          documentId: savedId,
          ...createLetterRequests(owner),
          onStatus: (status, error) => {
            const problem = status === 'error' ? saveProblemOf(error, owner) : null;
            if (opened.isOpen) setSaveState(problem ?? (status as 'saving' | 'saved'));
            if (status === 'saved') {
              opened.toldProblem = null;
              if (opened.problemId) snackbars.close(opened.problemId);
            }
            // Opened again meanwhile, it saves the same draft and speaks for itself.
            const now = session.current;
            const isOpenAgain = now !== null && now !== opened && now.documentId === opened.documentId;
            if (problem && !isOpenAgain) tellProblem(opened, problem);
          },
          onSaved: (record, { isLatest }) => {
            opened.basedOn = record.updatedAt;
            // After closing, a draft that is no longer this text was signed out or typed over.
            const isDraftOurs =
              opened.isOpen ||
              readLetterDraft(owner.scope(), opened.documentId)?.updatedAt === opened.letter.updatedAt;
            if (record.id !== opened.documentId) {
              const previousId = opened.documentId;
              opened.documentId = record.id;
              opened.letter = { ...opened.letter, id: record.id, slug: record.slug, createdAt: record.createdAt };
              if (opened.isOpen) {
                const saved = opened.letter;
                setView((now) => (now.phase === 'ready' ? { ...now, letter: saved } : now));
                replaceUrlId(record.id);
              }
              if (isDraftOurs) clearLetterDraft(owner.scope(), previousId);
            }
            if (!isDraftOurs) return;
            opened.isDraftKept = writeLetterDraft(owner.scope(), opened.letter, record.id, {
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
    [tellProblem],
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
    // What was said while it was open goes with it, so a failure from now on is said again.
    closing.toldProblem = null;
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
        const draft = readLetterDraft(getWorkspaceScope(), undefined);
        open(draft ? complete(letterOf(draft)) : newLetter(t('defaultTitle')), { isUnsaved: draft?.pending === true });
        return;
      }
      setView({ phase: 'loading' });
      const movedId = resolveMigratedDocumentId(urlId);
      const stored = await fetchWorkspaceDocumentById(movedId);
      if (!isCurrent()) return;
      const draft = readLetterDraft(getWorkspaceScope(), urlId);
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
        // It may be in an account whose session has ended.
        setView({ phase: 'missing', draft, signInHref: hasRegisteredSession() ? undefined : signInHref(urlId) });
      }
    })();
  }, [urlId, attempt, close, open, notify, t]);

  /** Saving goes on when the author is back, for example after signing in in another tab. */
  const recheckAuthor = useCallback(() => {
    const now = session.current;
    const isHeld = now?.toldProblem === 'signed-out' || now?.toldProblem === 'other-account';
    if (isHeld && now.owner.access() === 'open') now.saver.retry();
  }, []);

  useEffect(() => {
    const flush = () => session.current?.saver.flush({ keepalive: true });
    const onVisibility = () => (document.visibilityState === 'hidden' ? flush() : recheckAuthor());
    const onOnline = () => session.current?.saver.saveAgain();
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      const now = session.current;
      if (now?.saver.hasUnsaved() && !isTextKept(now)) event.preventDefault();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', recheckAuthor);
    window.addEventListener('pagehide', flush);
    window.addEventListener('online', onOnline);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', recheckAuthor);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('beforeunload', onBeforeUnload);
      close();
    };
  }, [close, recheckAuthor]);

  useEffect(
    () =>
      subscribeAuthBroadcast((kind) => {
        // Clearing here would take the letter's draft with it. Each account has its own data, and
        // the workspace removes a guest's.
        if (kind === 'login') return recheckAuthor();
        // Signed out in another tab: nothing may be written back to this browser.
        session.current?.saver.stop();
        close();
        clearAllWorkspaceClientData();
        router.replace(kind === 'logout' ? '/login' : '/dashboard');
        router.refresh();
      }),
    [router, close, recheckAuthor],
  );

  const change = useCallback((updater: (letter: CoverLetterDetail) => CoverLetterDetail) => {
    const now = session.current;
    if (!now) return;
    const letter = { ...updater(now.letter), updatedAt: new Date().toISOString() };
    now.letter = letter;
    keepDraft(now);
    now.saver.edit(letter);
    setView((view) => (view.phase === 'ready' ? { ...view, letter } : view));
  }, []);

  /** The open letter as it is now, also inside a callback of an older render. */
  const current = useCallback(() => session.current, []);

  /** The button beside the save status. */
  const solveSave = useCallback(() => {
    const now = session.current;
    if (!now) return;
    const access = now.owner.access();
    if (access === 'other-account') return rescue(now);
    if (access === 'signed-out' || now.toldProblem === 'signed-out') return signIn(now);
    now.toldProblem = null;
    now.saver.retry();
  }, [rescue, signIn]);

  /** `false`, and says why, when the author is no longer signed in. */
  const requireAuthor = useCallback(() => {
    const now = session.current;
    const access = now?.owner.access();
    if (!now || !access || access === 'open') return Boolean(now);
    now.toldProblem = null;
    tellProblem(now, access);
    return false;
  }, [tellProblem]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);

  /** The document is gone, so the browser's copy becomes a new one. */
  const openDraft = useCallback(
    (draft: LetterDraft) => open(complete(letterOf(draft)), { documentId: urlId, isUnsaved: true }),
    [open, urlId],
  );

  return { view, saveState, change, current, notify, solveSave, requireAuthor, reload, openDraft };
}

export type CoverLetterEditor = ReturnType<typeof useCoverLetter>;
