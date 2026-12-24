'use client';

import { useCallback, useEffect, useRef, useState, type Dispatch } from 'react';
import type { CvDetail } from '@/contracts/cv.contract';
import { ApiError } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { normalizeLegacyPersonalLinks } from '@/lib/resume-presets';
import {
  createWorkspaceDocument,
  fetchServerDocument,
  refreshLocalDocument,
  registerWorkspaceCleanupHook,
  resolveMigratedDocumentId,
  saveWorkspaceDocument,
  serverUpdatedAtOf,
  toCvDetail,
  type StoredDocumentRecord,
} from '@/lib/workspace-store';
import type { CvHistoryAction } from '../lib/cv-history-reducer';
import { createWriteLog, documentFingerprint } from '../lib/document-sync';
import { settleStoredDraft } from '../lib/draft-store';
import { loadBuilderDocument, type LoadedDocument } from '../lib/load-document';
import { deriveSaveStatus, resolveSaveOutcome, type SaveOutcome } from '../lib/save-outcome';
import { createSaveQueue, type SaveQueue } from '../lib/save-queue';
import { createSaveSession, type SaveSession } from '../lib/save-session';
import { buildUnloadPatch } from '../lib/unload-patch';
import { UNSAVED_DOCUMENT_KEY, useDocumentIdentity } from './use-document-identity';
import { useDraftMirror } from './use-draft-mirror';
import { useRemoteUpdates } from './use-remote-updates';

const LOAD_FAILED_OUTCOME: SaveOutcome = {
  status: 'error',
  errorKind: 'other',
  autoRetry: false,
  conflict: false,
};

/** Who made a change found through a 409 is not known. */
const UNKNOWN_EDITOR = { clientName: 'MCP Agent', toolName: 'update' };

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
  openVersions: (docId: string) => void;
  openTargetJd: (docId: string) => void;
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

  const sessionRef = useRef<SaveSession>(
    createSaveSession({ cv, dirty, atsScore, atsScoredCv, documentId })
  );
  const [writeLog] = useState(createWriteLog);
  const queueRef = useRef<SaveQueue | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    Object.assign(sessionRef.current, { cv, dirty, atsScore, atsScoredCv });
  }, [dirty, cv, atsScore, atsScoredCv]);

  const { writeMirror, scheduleMirror, flushMirrorForUnload, dropMirror } = useDraftMirror(
    sessionRef,
    writeLog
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

  const { showRemoteVersion, ...remoteUpdates } = useRemoteUpdates({
    sessionRef,
    queueRef,
    activeDocumentId,
    writeLog,
    setCv,
    noteServerVersion,
    markLoaded,
    writeMirror,
  });

  /** 409: either our own earlier save whose answer we missed, or somebody else's change. */
  const resolveConflict = useCallback(
    async (docId: string, stored: boolean): Promise<SaveOutcome> => {
      const event = { savedOnServer: false, hasSession: true, stored };
      let latest: StoredDocumentRecord;
      try {
        latest = await fetchServerDocument(docId);
      } catch (err) {
        const httpStatus = err instanceof ApiError ? err.status : null;
        return resolveSaveOutcome({ ...event, httpStatus });
      }
      const conflict = resolveSaveOutcome({ ...event, httpStatus: 409 });
      const current = sessionRef.current.cv;
      const fingerprint = documentFingerprint(toCvDetail(latest, current));
      if (writeLog.has(fingerprint) || fingerprint === documentFingerprint(current)) {
        noteServerVersion(latest.updatedAt);
        return { ...conflict, conflict: false, autoRetry: true, resend: true };
      }
      showRemoteVersion(latest, UNKNOWN_EDITOR);
      return conflict;
    },
    [noteServerVersion, showRemoteVersion, writeLog]
  );

  /** The document never loaded: get it first, and let the user choose if they typed meanwhile. */
  const loadMissingDocument = useCallback(
    async (docId: string): Promise<SaveOutcome> => {
      const event = { hasSession: true, httpStatus: null, stored: false };
      let latest: StoredDocumentRecord;
      try {
        latest = await fetchServerDocument(docId);
      } catch (err) {
        const httpStatus = err instanceof ApiError ? err.status : null;
        return resolveSaveOutcome({ ...event, savedOnServer: false, httpStatus });
      }
      if (sessionRef.current.dirty) {
        // Still marked as not loaded: until the user chooses, nothing may replace the stored CV.
        showRemoteVersion(latest, UNKNOWN_EDITOR);
        return resolveSaveOutcome({ ...event, savedOnServer: false, httpStatus: 409 });
      }
      markLoaded();
      noteServerVersion(latest.updatedAt);
      refreshLocalDocument(latest);
      setCv({
        __op: 'hydrate',
        cv: normalizeLegacyPersonalLinks(toCvDetail(latest, sessionRef.current.cv)),
      });
      return resolveSaveOutcome({ ...event, savedOnServer: true });
    },
    [markLoaded, noteServerVersion, setCv, showRemoteVersion]
  );

  const sendSnapshot = useCallback(
    async (snapshot: CvDetail, opts: { keepalive: boolean }): Promise<SaveOutcome> => {
      const session = sessionRef.current;
      const docId = session.documentId;
      if (!docId) {
        return resolveSaveOutcome({
          savedOnServer: false,
          hasSession: false,
          httpStatus: null,
          stored: writeMirror(snapshot),
        });
      }
      if (session.loadFailed) return loadMissingDocument(docId);

      const fingerprint = documentFingerprint(snapshot);
      writeLog.sent(fingerprint);
      // Unload path: write the mirror now (the debounce timer may never fire).
      if (opts.keepalive) writeMirror(snapshot);
      else scheduleMirror(snapshot);
      // A newer edit has its own save coming, and its draft must not be replaced by this one.
      const keepCopy = () => snapshot === session.cv && writeMirror(snapshot);

      const patch = {
        title: snapshot.title,
        templateId: snapshot.templateId,
        // Pair the score with the CV it was computed from; omit it when it lags the snapshot.
        atsScore: session.atsScoredCv === snapshot ? session.atsScore : undefined,
        designConfig: snapshot.designConfig,
        content: snapshot.content,
        expectedUpdatedAt: session.serverUpdatedAt,
      };
      try {
        const result = await saveWorkspaceDocument(docId, patch, {
          // Browsers refuse large keepalive bodies; a plain request still works if the page lives.
          keepalive: opts.keepalive && buildUnloadPatch(patch) !== null,
        });
        if (result.documentId !== docId) followDocumentMove();
        if (result.source === 'server') {
          const updatedAt = result.document?.updatedAt ?? null;
          writeLog.confirmed(fingerprint);
          noteServerVersion(updatedAt);
          settleStoredDraft(result.documentId, fingerprint, updatedAt);
          return resolveSaveOutcome({ ...result, savedOnServer: true });
        }
        if (result.hasSession) writeLog.lost(fingerprint);
        else writeLog.refused(fingerprint);
        const kept = keepCopy();
        return resolveSaveOutcome({ ...result, savedOnServer: false, stored: kept || result.stored });
      } catch (err) {
        const httpStatus = err instanceof ApiError ? err.status : null;
        if (httpStatus === null) writeLog.lost(fingerprint);
        else writeLog.refused(fingerprint);
        const stored = keepCopy();
        if (httpStatus === 409) return resolveConflict(session.documentId ?? docId, stored);
        return resolveSaveOutcome({ savedOnServer: false, hasSession: true, httpStatus, stored });
      }
    },
    [
      followDocumentMove,
      loadMissingDocument,
      noteServerVersion,
      resolveConflict,
      scheduleMirror,
      writeLog,
      writeMirror,
    ]
  );

  const ensurePersistedDocument = useCallback(async (): Promise<string> => {
    const session = sessionRef.current;
    await ensureSession();
    if (session.documentId) {
      followDocumentMove();
      return session.documentId;
    }
    const created = session.cv;
    const record = await createWorkspaceDocument({
      docType: 'resume',
      title: created.title || created.content.personalInfo.fullName || 'Untitled Resume',
      templateId: created.templateId,
      designConfig: created.designConfig,
      content: created.content,
    });
    adoptDocumentId(record.id, serverUpdatedAtOf(record));
    // An edit made meanwhile was only kept as a draft: there was no document to save it to.
    if (session.cv !== created) setCv({ __op: 'markUnsaved' });
    return record.id;
  }, [adoptDocumentId, followDocumentMove, setCv]);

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
        openVersions(docId ?? UNSAVED_DOCUMENT_KEY);
        openTargetJd(docId ?? UNSAVED_DOCUMENT_KEY);

        // Malformed local data must not keep the builder from opening.
        const load = () =>
          loadBuilderDocument({ docId, initialCv, initialDocument }).catch(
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
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushMirrorForUnload);
    return () => {
      window.removeEventListener('beforeunload', flushMirrorForUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', flushNow);
    };
  }, [clearSaveTimer, flushMirrorForUnload]);

  useEffect(() => {
    const session = sessionRef.current;
    session.mounted = true;
    const queue = createSaveQueue<CvDetail>({
      read: () => session.cv,
      hasUnsaved: () =>
        session.hydrated &&
        (session.dirty || session.loadFailed) &&
        session.cv !== session.clearedCv,
      canOverlap: () => session.serverUpdatedAt !== null,
      send: sendSnapshot,
      onStart: (background) => {
        // A retry nobody asked for leaves the shown status alone until it changes something.
        if (!background) setSaveBusy(true);
      },
      onSettled: (snapshot, outcome) => {
        setSaveBusy(false);
        setSettledSave({ cv: snapshot, outcome });
        if (outcome.status === 'saved') setCv({ __op: 'markSaved', cv: snapshot });
      },
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (id) => window.clearTimeout(id),
    });
    queueRef.current = queue;
    window.addEventListener('online', queue.online);
    const unregister = registerWorkspaceCleanupHook(() => {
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
  }, [dropMirror, flushMirrorForUnload, sendSnapshot, setCv]);

  return { saveStatus, saveErrorKind, retrySave, ensurePersistedDocument, ...remoteUpdates };
}
