'use client';

/** Opens a letter, keeps the edited copy, and saves it by itself. */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';
import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import { subscribeAuthBroadcast } from '@/lib/auth/client-session';
import {
  clearAllWorkspaceClientData,
  createDefaultCoverLetterContent,
  fetchWorkspaceDocumentById,
  resolveMigratedDocumentId,
  serverUpdatedAtOf,
  type StoredDocumentRecord,
} from '@/lib/workspace-store';
import { createWorkOwner, type WorkOwner } from '@/lib/workspace/work-owner';

import { completeContent, DEFAULT_LETTER_DESIGN, withContent } from '../lib/letter-content';
import { letterOf, withTextOf } from '../lib/letter-draft';
import { clearLetterDraft, readLetterDraft, writeLetterDraft } from '../lib/letter-draft-store';
import { createLetterSaver } from '../lib/letter-persistence';
import { createLetterRequests, saveProblemOf, type SaveProblem } from '../lib/letter-requests';
import {
  isTextKept,
  keepDraft,
  missingLetter,
  type LetterSession,
  type MissingLetter,
} from '../lib/letter-session';
import {
  forgetUnsentLetter,
  keepUnsentLetter,
  openStoredLetter,
  type UnsentLetter,
} from '../lib/letter-unsent';
import { clearProblem, setOpenLetter, useSaveProblems } from './use-save-problems';

export type LetterSaveState = 'new' | 'saving' | 'saved' | SaveProblem;

type View =
  | { phase: 'loading' }
  | ({ phase: 'missing' } & MissingLetter)
  | { phase: 'ready'; key: number; letter: CoverLetterDetail; unsent: UnsentLetter | null };

interface OpenOptions {
  owner: WorkOwner;
  documentId?: string;
  savedId?: string;
  cameFrom?: string;
  basedOn?: string;
  unsent?: UnsentLetter | null;
  isUnsaved: boolean;
}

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

const complete = (letter: CoverLetterDetail) => withContent(letter, completeContent(letter.content));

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
    },
    [t],
  );

  const open = useCallback(
    (
      letter: CoverLetterDetail,
      { owner, documentId, savedId, cameFrom, basedOn, unsent = null, isUnsaved }: OpenOptions,
    ) => {
      const opened: LetterSession = {
        documentId,
        letter,
        cameFrom,
        owner,
        basedOn,
        isDraftKept: true,
        toldProblem: null,
        isSigningIn: false,
        isOpen: true,
        snackbarIds: [],
        saver: createLetterSaver<CoverLetterDetail, StoredDocumentRecord>({
          documentId: savedId,
          ...createLetterRequests(owner, () => opened.basedOn),
          onStatus: (status, error) => {
            const problem = status === 'error' ? saveProblemOf(error, owner) : null;
            if (opened.isOpen) setSaveState(problem ?? (status as 'saving' | 'saved'));
            if (status === 'saved') clearProblem(opened);
            if (problem) problems.tell(opened, problem);
          },
          onSaved: (record, { isLatest }) => {
            // Not `updatedAt`: that is this device's own time when the save stayed here.
            opened.basedOn = serverUpdatedAtOf(record) ?? undefined;
            if (opened.chosenUnsentId && !record.localEdit) {
              forgetUnsentLetter(owner.scope(), record.id, opened.chosenUnsentId);
              opened.chosenUnsentId = undefined;
            }
            // After closing, a draft that is no longer this text was signed out or typed over.
            const isDraftOurs =
              opened.isOpen ||
              readLetterDraft(owner.scope(), opened.documentId)?.updatedAt === opened.letter.updatedAt;
            if (record.id !== opened.documentId) {
              const previousId = opened.documentId;
              opened.documentId = record.id;
              opened.cameFrom = opened.letter.id;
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
              basedOn: opened.basedOn,
              cameFrom: opened.cameFrom,
            });
          },
        }),
      };
      session.current = opened;
      setOpenLetter(opened);
      setView({ phase: 'ready', key: ++openCount.current, letter, unsent });
      setSaveState(documentId ? 'saved' : 'new');
      if (isUnsaved) opened.saver.edit(letter);
    },
    [problems],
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
    setOpenLetter(null);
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
        const owner = createWorkOwner();
        const draft = readLetterDraft(owner.scope(), undefined);
        const letter = draft ? complete(letterOf(draft)) : newLetter(t('defaultTitle'));
        open(letter, { owner, isUnsaved: draft?.pending === true });
        return;
      }
      setView({ phase: 'loading' });
      const movedId = resolveMigratedDocumentId(urlId);
      const reader = createWorkOwner();
      const stored = await fetchWorkspaceDocumentById(movedId);
      if (!isCurrent()) return;
      const missing = missingLetter(urlId);
      const { draft, owner } = missing;
      // What was read for one person is not opened, and then saved, as another's.
      if (stored && reader.access() === 'open') {
        // A CV must never be opened, and then saved, as a letter.
        if (stored.docType === 'resume') return setView({ phase: 'missing', ...missing, draft: null });
        if (movedId !== urlId) replaceUrlId(movedId);
        const { letter, isRecovered, basedOn, unsent } = openStoredLetter(owner.scope(), stored, urlId, draft);
        open(complete(letter), {
          owner,
          documentId: stored.id,
          savedId: stored.id,
          cameFrom: draft?.cameFrom,
          basedOn,
          unsent,
          isUnsaved: isRecovered,
        });
        if (isRecovered) notify(t('recovered'));
      } else if (draft?.pending) {
        open(complete(letterOf(draft)), {
          owner,
          documentId: urlId,
          savedId: urlId,
          cameFrom: draft.cameFrom,
          basedOn: draft.basedOn,
          isUnsaved: true,
        });
        notify(t('recovered'));
      } else {
        setView({ phase: 'missing', ...missing });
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

  /** Puts this device's unsent text in place of the open letter. Undo swaps them again. */
  const openUnsent = useCallback(
    (unsent: UnsentLetter) => {
      const now = session.current;
      if (!now?.documentId) return;
      const { letter: before, documentId } = now;
      const offer = (next: UnsentLetter | null) =>
        setView((view) => (view.phase === 'ready' ? { ...view, unsent: next } : view));

      now.chosenUnsentId = unsent.id;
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
    if (access === 'other-account') return problems.download(now);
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
  };
}

export type CoverLetterEditor = ReturnType<typeof useCoverLetter>;
