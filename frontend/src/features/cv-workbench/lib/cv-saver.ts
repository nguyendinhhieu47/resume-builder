/**
 * @file cv-saver.ts
 * @description Sends the open CV to the server, only ever as the person who opened it, and says
 * what came of it. The one place of the builder that saves or creates its document.
 */

import type { CvDetail } from '@/contracts/cv.contract';
import { ApiError } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { normalizeLegacyPersonalLinks } from '@/lib/resume-presets';
import { createWorkspaceDocument } from '@/lib/workspace/create-document';
import { fetchServerDocument, saveDocumentScore, saveWorkspaceDocument } from '@/lib/workspace/documents-repo';
import { refreshLocalDocument } from '@/lib/workspace/local-documents';
import { serverUpdatedAtOf } from '@/lib/workspace/local-edits';
import { toCvDetail } from '@/lib/workspace/seed-data';
import { hasActiveClientSession, NO_DESIGN, type StoredDocumentRecord } from '@/lib/workspace/types';
import { checkAuthor } from '@/lib/workspace/work-owner';
import { documentFingerprint, type WriteLog } from './document-sync';
import { hasPlaceForDrafts, settleStoredDraft } from './draft-store';
import { resolveSaveOutcome, type SaveOutcome } from './save-outcome';
import type { SaveSession } from './save-session';
import { buildUnloadPatch } from './unload-patch';

export interface CvSaverDeps {
  session: SaveSession;
  writeLog: WriteLog;
  /** Writes the draft now; returns whether the browser kept it. */
  writeMirror: (cv: CvDetail) => boolean;
  scheduleMirror: (cv: CvDetail) => void;
  noteServerVersion: (updatedAt: string | null) => void;
  followDocumentMove: () => void;
  adoptDocumentId: (id: string, serverUpdatedAt: string | null) => void;
  markLoaded: () => void;
  /** Shows the CV as it was found on the server. */
  hydrate: (cv: CvDetail) => void;
  /** An edit was made that no save has sent. */
  markUnsaved: () => void;
  /** Somebody else changed the CV: the person chooses. */
  askAboutVersion: (latest: StoredDocumentRecord) => void;
}

/** Only `status` matters of an error; without one no answer came. */
const statusOf = (err: unknown): number | null => (err instanceof ApiError ? err.status : null);

export function createCvSaver(deps: CvSaverDeps) {
  const { session, writeLog, writeMirror, noteServerVersion } = deps;
  const isAuthorHere = () => session.owner.access() === 'open';

  /**
   * For anybody but the author an answer says nothing about the CV, only that they are gone. What
   * a guest did not keep has no author to wait for: it is refused for good.
   */
  const refused = (httpStatus: number | null, stored: boolean): SaveOutcome => {
    const access = session.owner.access();
    const status = access === 'open' ? httpStatus : access === 'discarded' ? 403 : 401;
    return resolveSaveOutcome({ savedOnServer: false, hasSession: true, httpStatus: status, stored });
  };

  /**
   * 409: our own earlier save whose answer we missed, a newer version with the content we have
   * (another tab stored the score), or somebody else's change.
   */
  const resolveConflict = async (docId: string, stored: boolean): Promise<SaveOutcome> => {
    let latest: StoredDocumentRecord;
    try {
      latest = await fetchServerDocument(docId);
    } catch (err) {
      return refused(statusOf(err), stored);
    }
    const conflict = refused(409, stored);
    if (!conflict.conflict) return conflict;
    const current = session.cv;
    const fingerprint = documentFingerprint(toCvDetail(latest, current));
    if (writeLog.has(fingerprint) || fingerprint === documentFingerprint(current)) {
      noteServerVersion(latest.updatedAt);
      return { ...conflict, conflict: false, autoRetry: true, resend: true };
    }
    deps.askAboutVersion(latest);
    return conflict;
  };

  /** The server's version replaces the one on screen, and edits start from it. Returns what to show. */
  const takeServerVersion = (record: StoredDocumentRecord): CvDetail => {
    refreshLocalDocument(record);
    noteServerVersion(record.updatedAt);
    const stored = toCvDetail(record, session.cv);
    writeLog.opened(documentFingerprint(stored));
    return normalizeLegacyPersonalLinks(stored);
  };

  /** The document never loaded: get it first, and let the user choose if they typed meanwhile. */
  const loadMissingDocument = async (docId: string): Promise<SaveOutcome> => {
    let latest: StoredDocumentRecord;
    try {
      latest = await fetchServerDocument(docId);
    } catch (err) {
      return refused(statusOf(err), false);
    }
    if (!isAuthorHere()) return refused(401, false);
    if (session.dirty) {
      // Still marked as not loaded: until the user chooses, nothing may replace the stored CV.
      deps.askAboutVersion(latest);
      return refused(409, false);
    }
    deps.markLoaded();
    deps.hydrate(takeServerVersion(latest));
    return resolveSaveOutcome({ savedOnServer: true, hasSession: true, httpStatus: null, stored: false });
  };

  /** The document that got a score from here, with an edit or alone. */
  let scoredDocumentId: string | null = null;

  const send = async (snapshot: CvDetail, opts: { keepalive: boolean }): Promise<SaveOutcome> => {
    const { documentId: docId, owner: author } = session;
    if (!isAuthorHere()) return refused(401, writeMirror(snapshot));
    if (!docId) {
      const stored = writeMirror(snapshot);
      return resolveSaveOutcome({ savedOnServer: false, hasSession: false, httpStatus: null, stored });
    }
    if (session.loadFailed) return loadMissingDocument(docId);

    const fingerprint = documentFingerprint(snapshot);
    writeLog.sent(fingerprint);
    // Unload path: write the mirror now (the debounce timer may never fire).
    if (opts.keepalive) writeMirror(snapshot);
    else deps.scheduleMirror(snapshot);
    // A newer edit has its own save coming, and its draft must not be replaced by this one.
    const keepCopy = () => snapshot === session.cv && writeMirror(snapshot);

    const patch = {
      title: snapshot.title,
      templateId: snapshot.templateId,
      // Pair the score with the CV it was computed from; omit it when it lags the snapshot.
      atsScore: session.atsScoredCv === snapshot ? session.atsScore : undefined,
      designConfig: snapshot.designConfig ?? NO_DESIGN,
      content: snapshot.content,
      expectedUpdatedAt: session.serverUpdatedAt,
    };
    const sentAt = Date.now();
    try {
      const result = await saveWorkspaceDocument(docId, patch, {
        // Browsers refuse large keepalive bodies; a plain request still works if the page lives.
        keepalive: opts.keepalive && buildUnloadPatch(patch) !== null,
      });
      if (result.documentId !== docId) deps.followDocumentMove();
      if (result.source === 'server') {
        const updatedAt = result.document?.updatedAt ?? null;
        writeLog.confirmed(fingerprint);
        if (patch.atsScore !== undefined) scoredDocumentId = result.documentId;
        noteServerVersion(updatedAt);
        settleStoredDraft(result.documentId, fingerprint, updatedAt, { scope: author.scope(), sentAt });
        // Another CV's edit that had to make room for this one may exist on this page only.
        const savedOnServer = hasPlaceForDrafts(author.scope());
        return resolveSaveOutcome({ ...result, savedOnServer, stored: false });
      }
      if (result.hasSession) writeLog.lost(fingerprint);
      else writeLog.refused(fingerprint);
      const stored = keepCopy() || result.stored;
      if (!isAuthorHere()) return refused(401, stored);
      return resolveSaveOutcome({ ...result, savedOnServer: false, stored });
    } catch (err) {
      const httpStatus = statusOf(err);
      if (httpStatus === null) writeLog.lost(fingerprint);
      else writeLog.refused(fingerprint);
      const stored = keepCopy();
      if (httpStatus === 409) {
        // Another tab may have given it another id: the version to compare with is under that.
        deps.followDocumentMove();
        return resolveConflict(session.documentId ?? docId, stored);
      }
      return refused(httpStatus, stored);
    }
  };

  /** The id of the open CV as a document, which is created when it is not one yet. */
  const ensurePersisted = async (): Promise<string> => {
    checkAuthor(session.owner);
    await ensureSession();
    checkAuthor(session.owner);
    if (session.documentId) {
      deps.followDocumentMove();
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
    if (!record.localEdit) writeLog.opened(documentFingerprint(toCvDetail(record, created)));
    deps.adoptDocumentId(record.id, serverUpdatedAtOf(record));
    // An edit made meanwhile was only kept as a draft: there was no document to save it to.
    if (session.cv !== created) deps.markUnsaved();
    return record.id;
  };

  /**
   * Stores the score of a CV that is just open, when the server has none. Later ones travel with
   * the edits. It is not part of the CV: a failure is not shown, and the next opening tries again.
   */
  const saveScore = async (stored: number | null): Promise<void> => {
    const { documentId, serverUpdatedAt, atsScore } = session;
    const isSettled = session.hydrated && !session.loadFailed && !session.dirty && session.atsScoredCv === session.cv;
    if (!documentId || !serverUpdatedAt || !isSettled || stored !== null || scoredDocumentId === documentId) return;
    if (!isAuthorHere() || !hasActiveClientSession()) return;
    const updatedAt = await saveDocumentScore(documentId, atsScore, serverUpdatedAt).catch(() => null);
    if (!updatedAt) return;
    scoredDocumentId = documentId;
    if (session.documentId === documentId) noteServerVersion(updatedAt);
  };

  return { send, ensurePersisted, saveScore, takeServerVersion };
}

export type CvSaver = ReturnType<typeof createCvSaver>;
