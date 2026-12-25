'use client';

/** Opens a letter, keeps the edited copy, and saves it by itself. */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { useGuestHandover } from '@/components/guest-handover';
import { snackbars } from '@/components/snackbar';
import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import { subscribeAuthBroadcast } from '@/lib/auth/client-session';
import { clearWorkspaceFor } from '@/lib/workspace-store';
import { watchTabOnlyWork } from '@/lib/workspace/tab-only';
import type { WorkOwner } from '@/lib/workspace/work-owner';

import { letterOf, withTextOf } from '../lib/letter-draft';
import { releaseLetter } from '../lib/letter-lock';
import {
  complete,
  findLetter,
  findNewLetter,
  startLetter,
  type LetterScreen,
  type OpenOptions,
} from '../lib/letter-opening';
import {
  isOnlyOnPage,
  keepDraft,
  leaveLetter,
  type LetterSaveState,
  type LetterSession,
  type MissingLetter,
} from '../lib/letter-session';
import { forgetUnsentLetter, keepUnsentLetter, type UnsentLetter } from '../lib/letter-unsent';
import { clearProblem, setOpenLetter, useSaveProblems } from './use-save-problems';

export type { LetterSaveState } from '../lib/letter-session';

type View =
  | { phase: 'loading' }
  | ({ phase: 'missing' } & MissingLetter)
  | { phase: 'trashed'; documentId: string; owner: WorkOwner }
  | { phase: 'ready'; key: number; letter: CoverLetterDetail; unsent: UnsentLetter | null; isTrashed: boolean };

/** Shallow, so that nothing remounts, the caret stays, and it works offline. */
function replaceUrlId(id: string) {
  const url = new URL(window.location.href);
  url.searchParams.set('id', id);
  // With its own state in it, Next.js takes the entry for one of its own and `useSearchParams`
  // keeps the old id.
  window.history.replaceState(null, '', url);
}

export function useCoverLetter() {
  const router = useRouter();
  const problems = useSaveProblems();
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
      return id;
    },
    [t],
  );

  /** The open letter stops touching the page. */
  const detach = useCallback((): LetterSession | null => {
    const closing = session.current;
    if (!closing) return null;
    session.current = null;
    setOpenLetter(null);
    closing.isOpen = false;
    // What was said while it was open goes with it, so a failure from now on is said again.
    closing.toldProblem = null;
    closing.snackbarIds.forEach((id) => snackbars.close(id));
    return closing;
  }, []);

  const showTrashed = useCallback(
    (isTrashed: boolean) =>
      setView((now) => (now.phase === 'ready' && now.isTrashed !== isTrashed ? { ...now, isTrashed } : now)),
    [],
  );

  const open = useCallback(
    (first: CoverLetterDetail, firstOptions: OpenOptions) => {
      const screen: LetterScreen = {
        showState: setSaveState,
        showSavedAs: (saved) => {
          setView((now) => (now.phase === 'ready' ? { ...now, letter: saved } : now));
          replaceUrlId(saved.id);
        },
        showTrashed,
        reopen: (letter, options) => {
          detach();
          if (options.documentId) replaceUrlId(options.documentId);
          show(letter, options);
        },
        tellProblem: problems.tell,
        clearProblem,
      };
      const show = (letter: CoverLetterDetail, options: OpenOptions) => {
        setSaveState(options.documentId ? 'saved' : 'new');
        const opened = startLetter(letter, options, screen);
        session.current = opened;
        setOpenLetter(opened);
        setView({ phase: 'ready', key: ++openCount.current, letter, unsent: options.unsent ?? null, isTrashed: Boolean(options.isTrashed) });
      };
      show(first, firstOptions);
    },
    [problems, detach, showTrashed],
  );

  /**
   * Also cancels a load that is still on its way. What is unsaved is still sent; the letter just
   * stops touching the page.
   */
  const close = useCallback(() => {
    loadCount.current++;
    const closing = detach();
    if (!closing) return;
    closing.saver.flush();
    leaveLetter(closing);
    if (!closing.saver.hasUnsaved()) releaseLetter(closing.letter.id);
  }, [detach]);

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
        const { letter, options } = await findNewLetter(t('defaultTitle'));
        if (isCurrent()) open(letter, options);
        else releaseLetter(letter.id);
        return;
      }
      setView({ phase: 'loading' });
      const found = await findLetter(urlId, isCurrent);
      if (!found) return;
      if (found.phase === 'cv') return router.replace(`/cv-builder?id=${encodeURIComponent(urlId)}`);
      if (found.phase !== 'found') return setView(found);
      const { letter, options, isRecovered } = found;
      if (options.documentId && options.documentId !== urlId) replaceUrlId(options.documentId);
      open(letter, options);
      if (isRecovered) notify(t('recovered'));
    })();
  }, [urlId, attempt, close, open, notify, router, t]);

  /** Saving goes on when the author is back, for example after signing in in another tab. */
  const recheckAuthor = useCallback(() => {
    const now = session.current;
    const isHeld = now?.toldProblem === 'signed-out' || now?.toldProblem === 'other-account';
    if (isHeld && now.owner.access() === 'open') now.saver.retry();
  }, []);

  useEffect(() => {
    const flush = () => session.current?.saver.flush({ keepalive: true });
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
      // Another tab may have saved the letter while this one was in the background.
      else void session.current?.refresh();
    };
    const onOnline = () => session.current?.saver.saveAgain();
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      const now = session.current;
      if (now && isOnlyOnPage(now)) event.preventDefault();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    window.addEventListener('online', onOnline);
    window.addEventListener('beforeunload', onBeforeUnload);
    watchTabOnlyWork();
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('beforeunload', onBeforeUnload);
      close();
    };
  }, [close]);

  useGuestHandover({
    owner: () => session.current?.owner,
    onReturn: recheckAuthor,
    onDiscarded: () => {
      if (!session.current) return;
      setSaveState('discarded');
      problems.tell(session.current, 'discarded');
    },
  });

  useEffect(
    () =>
      subscribeAuthBroadcast((kind) => {
        // Clearing here would take the letter's draft with it, and each account has its own data.
        if (kind === 'login') return;
        // Signed out in another tab: nothing may be written back to this browser.
        session.current?.saver.stop();
        close();
        clearWorkspaceFor(kind, { isElsewhere: true });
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
    keepDraft(now);
    now.saver.edit(letter);
    setView((view) => (view.phase === 'ready' ? { ...view, letter } : view));
  }, []);

  /** Puts this device's unsent text in place of the open letter. Undo swaps them again. */
  const openUnsent = useCallback(
    (unsent: UnsentLetter) => {
      const now = session.current;
      if (!now?.documentId) return;
      const { letter: before, documentId } = now;
      const offer = (next: UnsentLetter | null) =>
        setView((view) => (view.phase === 'ready' ? { ...view, unsent: next } : view));

      now.chosenUnsentId = unsent.id;
      // It becomes the letter, so its draft holds it.
      if (now.unkept === unsent) now.unkept = undefined;
      change((letter) => complete(withTextOf(letter, unsent.draft)));
      offer(null);
      notify(t('unsentOpened'), {
        label: t('undo'),
        onAction: () => {
          const scope = now.owner.scope();
          const kept = keepUnsentLetter(scope, documentId, { ...now.letter, pending: true });
          // Without room for it, the letter stays as it is.
          if (!kept) return;
          now.chosenUnsentId = undefined;
          forgetUnsentLetter(scope, documentId, unsent.id);
          change((letter) => withTextOf(letter, before));
          offer(kept);
        },
      });
    },
    [change, notify, t],
  );

  /** The open letter as it is now, also inside a callback of an older render. */
  const current = useCallback(() => session.current, []);

  /** The button beside the save status. */
  const solveSave = useCallback(() => {
    const now = session.current;
    if (!now) return;
    const access = now.owner.access();
    if (access === 'other-account' || access === 'discarded') return problems.download(now);
    if (access === 'signed-out' || now.toldProblem === 'signed-out') return problems.signIn(now);
    now.toldProblem = null;
    now.saver.retry();
  }, [problems]);

  /** `false`, and says why, when the author is no longer signed in. */
  const requireAuthor = useCallback(() => {
    const now = session.current;
    const access = now?.owner.access();
    if (!now || !access || access === 'open') return Boolean(now);
    now.toldProblem = null;
    problems.tell(now, access);
    return false;
  }, [problems]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);

  /** The document is gone, so the browser's copy becomes a new one. */
  const openDraft = useCallback(
    ({ draft, owner }: MissingLetter) => {
      if (draft) open(complete(letterOf(draft)), { owner, documentId: urlId, isUnsaved: true });
    },
    [open, urlId],
  );

  return {
    view,
    saveState,
    change,
    current,
    notify,
    solveSave,
    requireAuthor,
    reload,
    openDraft,
    openUnsent,
    showTrashed,
  };
}

export type CoverLetterEditor = ReturnType<typeof useCoverLetter>;
