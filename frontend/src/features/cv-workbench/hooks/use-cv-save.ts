'use client';

import { useCallback, useEffect, useRef, useState, type Dispatch } from 'react';
import { useGuestHandover } from '@/components/guest-handover';
import type { CvDetail } from '@/contracts/cv.contract';
import {
  registerWorkspaceCleanupHook,
  resolveMigratedDocumentId,
  UNSAVED_DOCUMENT_KEY,
} from '@/lib/workspace-store';
import { createWorkOwner, type WorkOwner } from '@/lib/workspace/work-owner';
import type { CvHistoryAction } from '../lib/cv-history-reducer';
import { createCvSaver, type CvSaver } from '../lib/cv-saver';
import { createWriteLog } from '../lib/document-sync';
import { isOnlyOnPage } from '../lib/draft-store';
import { loadBuilderDocument, type LoadedDocument } from '../lib/load-document';
import { deriveSaveStatus, type SaveOutcome } from '../lib/save-outcome';
import { createSaveQueue, type SaveQueue } from '../lib/save-queue';
import { createSaveSession, type SaveSession } from '../lib/save-session';
import { useDocumentIdentity } from './use-document-identity';
import { useDraftMirror } from './use-draft-mirror';
import { useRemoteUpdates } from './use-remote-updates';
import { useScoreSave } from './use-score-save';

const LOAD_FAILED_OUTCOME: SaveOutcome = {
  status: 'error',
  errorKind: 'other',
  autoRetry: false,
  conflict: false,
};

/** Who made a change found through a 409 is not known. */
const UNKNOWN_EDITOR = { clientName: null, toolName: 'update' };

interface UseCvSaveInput {
  /** The document the page was opened with, and what the page fetched for it. */
  documentId?: string;
  initialCv?: CvDetail;
  initialDocument?: CvDetail;
  cv: CvDetail;
  dirty: boolean;
  hydrated: boolean;
  setCv: Dispatch<CvHistoryAction>;
  atsScore: number;
  /** The CV the score was computed from. */
  atsScoredCv: CvDetail;
  activeDocumentId: string | undefined;
  setActiveDocumentId: (id: string) => void;
  openVersions: (docId: string, owner: WorkOwner) => void;
  openTargetJd: (docId: string, owner: WorkOwner) => void;
  renameTargetJd: (docId: string) => void;
}

/** Loads the open CV, saves every edit, and says honestly where the last one ended up. */
export function useCvSave(input: UseCvSaveInput) {
  const { documentId, initialCv, initialDocument, cv, dirty, hydrated, setCv } = input;
  const { atsScore, atsScoredCv, activeDocumentId, setActiveDocumentId } = input;
  const { openVersions, openTargetJd, renameTargetJd } = input;

  const [saveBusy, setSaveBusy] = useState(false);
  const [settledSave, setSettledSave] = useState<{ cv: CvDetail; outcome: SaveOutcome } | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const settledOutcome =
    settledSave?.cv === cv ? settledSave.outcome : loadFailed ? LOAD_FAILED_OUTCOME : null;
  const saveStatus = deriveSaveStatus({
    dirty: dirty || loadFailed,
    busy: saveBusy,
    settled: settledOutcome,
  });
  const saveErrorKind = saveStatus === 'error' ? (settledOutcome?.errorKind ?? 'other') : null;

  const [firstOwner] = useState(createWorkOwner);
  const sessionRef = useRef<SaveSession>(
    createSaveSession({ cv, dirty, atsScore, atsScoredCv, documentId, owner: firstOwner })
  );
  const [writeLog] = useState(createWriteLog);
  const queueRef = useRef<SaveQueue | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  /** The last save was not sent because the author's session is over. */
  const waitsForAuthor = useRef(false);

  useEffect(() => {
    Object.assign(sessionRef.current, { cv, dirty, atsScore, atsScoredCv });
  }, [dirty, cv, atsScore, atsScoredCv]);

  // The save was answered before: saving once more says that it is not done, and tries again.
  const saveAgain = useCallback(() => setCv({ __op: 'markUnsaved' }), [setCv]);
  const { writeMirror, scheduleMirror, flushMirrorForUnload, dropMirror } = useDraftMirror(
    sessionRef,
    writeLog,
    saveAgain
  );

  const { noteServerVersion, adoptDocumentId, followDocumentMove } = useDocumentIdentity({
    sessionRef,
    setActiveDocumentId,
    openVersions,
    renameTargetJd,
  });

  const markLoaded = useCallback(() => {
    sessionRef.current.loadFailed = false;
    setLoadFailed(false);
  }, []);

  const saverRef = useRef<CvSaver | null>(null);
  const { showRemoteVersion, ...remoteUpdates } = useRemoteUpdates({
    sessionRef,
    queueRef,
    saverRef,
    activeDocumentId,
    writeLog,
    setCv,
    noteServerVersion,
    markLoaded,
    writeMirror,
  });

  const checkScore = useScoreSave({ saverRef, cv, dirty, hydrated, atsScoredCv });
  const ensurePersistedDocument = useCallback(async (): Promise<string> => {
    if (!saverRef.current) throw new Error('The CV is not open');
    return saverRef.current.ensurePersisted();
  }, []);

  /** Who has the CV open: what is kept, made or asked for it is theirs. */
  const getOwner = useCallback(() => sessionRef.current.owner, []);

  const retrySave = useCallback(() => queueRef.current?.retry(), []);

  useEffect(() => {
    let superseded = false;
    const raf = requestAnimationFrame(() => {
      void (async () => {
        const session = sessionRef.current;
        let docId = documentId ? resolveMigratedDocumentId(documentId) : undefined;
        // The page sent new props for the CV that is already open: keep what is not saved yet.
        const keepScreen = () =>
          superseded ||
          (docId !== undefined && session.hydratedDocumentId === docId && session.dirty);
        if (keepScreen()) return;
        followDocumentMove();
        session.owner = createWorkOwner();
        openVersions(docId ?? UNSAVED_DOCUMENT_KEY, session.owner);
        openTargetJd(docId ?? UNSAVED_DOCUMENT_KEY, session.owner);

        // Malformed local data must not keep the builder from opening.
        const load = () =>
          loadBuilderDocument({ docId, initialCv, initialDocument, owner: session.owner }).catch(
            (): LoadedDocument => ({
              baseUpdatedAt: null,
              unsaved: false,
              missing: docId !== undefined,
            })
          );
        let loaded = await load();
        if (docId !== undefined && resolveMigratedDocumentId(docId) !== docId) {
          // An import gave it another id while it was loading.
          docId = resolveMigratedDocumentId(docId);
          loaded = await load();
        }
        // The user may have started typing while the document was on its way.
        if (keepScreen()) return;
        writeLog.restore(loaded.pendingWrites ?? []);
        if (loaded.baseFingerprint) writeLog.opened(loaded.baseFingerprint);
        if (loaded.storedScore !== undefined) checkScore(loaded.storedScore);
        session.serverUpdatedAt = loaded.baseUpdatedAt;
        session.loadFailed = loaded.missing;
        setLoadFailed(loaded.missing);
        session.hydrated = true;
        session.hydratedDocumentId = docId ?? null;
        setCv({ __op: 'hydrate', cv: loaded.cv, dirty: loaded.unsaved });
      })();
    });
    return () => {
      superseded = true;
      cancelAnimationFrame(raf);
    };
  }, [
    checkScore,
    documentId,
    followDocumentMove,
    initialCv,
    initialDocument,
    openTargetJd,
    openVersions,
    setCv,
    writeLog,
  ]);

  const clearSaveTimer = useCallback(() => {
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;
  }, []);

  useEffect(() => {
    if (!hydrated || !dirty) return;
    clearSaveTimer();
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      queueRef.current?.request();
    }, 450);
    return clearSaveTimer;
  }, [cv, hydrated, dirty, atsScore, clearSaveTimer]);

  useEffect(() => {
    const flushNow = () => {
      flushMirrorForUnload();
      if (!sessionRef.current.dirty || !sessionRef.current.documentId) return;
      clearSaveTimer();
      queueRef.current?.flush();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      flushMirrorForUnload();
      if (isOnlyOnPage(sessionRef.current, writeLog)) event.preventDefault();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', warnBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', flushNow);
    };
  }, [clearSaveTimer, flushMirrorForUnload, writeLog]);

  const tellHandover = useGuestHandover({
    owner: getOwner,
    /** Saving goes on when the author is back, for example after signing in in another tab. */
    onReturn: () => {
      if (!waitsForAuthor.current || sessionRef.current.owner.access() !== 'open') return;
      waitsForAuthor.current = false;
      queueRef.current?.retry();
    },
    onDiscarded: (tell) => {
      tell();
      // The status then says that it is not saved.
      setCv({ __op: 'markUnsaved' });
    },
  });

  useEffect(() => {
    const session = sessionRef.current;
    session.mounted = true;
    const saver = createCvSaver({
      session,
      writeLog,
      writeMirror,
      scheduleMirror,
      noteServerVersion,
      followDocumentMove,
      adoptDocumentId,
      markLoaded,
      hydrate: (loaded) => setCv({ __op: 'hydrate', cv: loaded }),
      markUnsaved: () => setCv({ __op: 'markUnsaved' }),
      askAboutVersion: (latest) => showRemoteVersion(latest, UNKNOWN_EDITOR),
    });
    saverRef.current = saver;
    const queue = createSaveQueue<CvDetail>({
      read: () => session.cv,
      hasUnsaved: () =>
        session.hydrated &&
        (session.dirty || session.loadFailed) &&
        session.cv !== session.clearedCv,
      canOverlap: () => session.serverUpdatedAt !== null,
      send: saver.send,
      onStart: (background) => {
        // A retry nobody asked for leaves the shown status alone until it changes something.
        if (!background) setSaveBusy(true);
      },
      onSettled: (snapshot, outcome) => {
        setSaveBusy(false);
        waitsForAuthor.current = outcome.errorKind === 'session';
        setSettledSave({ cv: snapshot, outcome });
        if (outcome.status === 'saved') setCv({ __op: 'markSaved', cv: snapshot });
        // Why it was not saved may be news to this tab.
        else tellHandover();
      },
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (id) => window.clearTimeout(id),
    });
    queueRef.current = queue;
    window.addEventListener('online', queue.online);
    const unregister = registerWorkspaceCleanupHook((whose) => {
      // An account's CV that waits for its author to sign in again is not the guest's.
      if (whose === 'guest' && !session.owner.isGuest) return;
      session.clearedCv = session.cv;
      dropMirror();
      queue.cancel();
    });
    return () => {
      window.removeEventListener('online', queue.online);
      unregister();
      flushMirrorForUnload();
      queue.dispose();
      session.mounted = false;
    };
  }, [
    adoptDocumentId,
    dropMirror,
    flushMirrorForUnload,
    followDocumentMove,
    markLoaded,
    noteServerVersion,
    scheduleMirror,
    setCv,
    showRemoteVersion,
    tellHandover,
    writeLog,
    writeMirror,
  ]);

  return { saveStatus, saveErrorKind, retrySave, getOwner, ensurePersistedDocument, ...remoteUpdates };
}
