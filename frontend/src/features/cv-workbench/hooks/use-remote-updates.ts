'use client';

import { useCallback, useRef, useState, type Dispatch, type RefObject } from 'react';
import type { CvDetail } from '@/contracts/cv.contract';
import { useAgentEvents } from '@/lib/agent-events';
import { normalizeLegacyPersonalLinks } from '@/lib/resume-presets';
import {
  fetchServerDocument,
  toCvDetail,
  upsertLocalDocument,
  type StoredDocumentRecord,
} from '@/lib/workspace-store';
import type { CvHistoryAction } from '../lib/cv-history-reducer';
import type { CvSaver } from '../lib/cv-saver';
import { documentFingerprint, isNewerTimestamp, type WriteLog } from '../lib/document-sync';
import type { SaveQueue } from '../lib/save-queue';
import type { SaveSession } from '../lib/save-session';

export interface RemoteAgentNotice {
  /** Null when it is not known who made the change. */
  clientName: string | null;
  toolName: string;
  versionId?: string;
}

export interface PendingRemoteUpdate extends RemoteAgentNotice {
  cv: CvDetail;
  serverUpdatedAt?: string;
}

interface UseRemoteUpdatesInput {
  sessionRef: RefObject<SaveSession>;
  queueRef: RefObject<SaveQueue | null>;
  saverRef: RefObject<CvSaver | null>;
  activeDocumentId: string | undefined;
  writeLog: WriteLog;
  setCv: Dispatch<CvHistoryAction>;
  noteServerVersion: (updatedAt: string | null) => void;
  markLoaded: () => void;
  writeMirror: (cv: CvDetail) => boolean;
}

/** Changes somebody else made to the open CV: shown at once, or asked about when both edited. */
export function useRemoteUpdates(input: UseRemoteUpdatesInput) {
  const { sessionRef, queueRef, saverRef, activeDocumentId, writeLog, setCv } = input;
  const { noteServerVersion, markLoaded, writeMirror } = input;
  const [remoteNotice, setRemoteNotice] = useState<RemoteAgentNotice | null>(null);
  const [pendingRemoteUpdate, setPendingRemoteUpdate] = useState<PendingRemoteUpdate | null>(null);
  const recordRef = useRef<StoredDocumentRecord | null>(null);

  const showRemoteVersion = useCallback(
    (record: StoredDocumentRecord, info: RemoteAgentNotice) => {
      recordRef.current = record;
      setPendingRemoteUpdate({
        ...info,
        cv: normalizeLegacyPersonalLinks(toCvDetail(record, sessionRef.current.cv)),
        serverUpdatedAt: record.updatedAt,
      });
    },
    [sessionRef]
  );

  useAgentEvents({
    enabled: Boolean(activeDocumentId),
    onEvent: useCallback(
      (event) => {
        if (event.type !== 'document.updated' || !activeDocumentId || event.documentId !== activeDocumentId) {
          return;
        }
        void fetchServerDocument(activeDocumentId)
          .then((doc) => {
            if (sessionRef.current.owner.access() !== 'open') return;
            // Our own later save is already on screen.
            if (isNewerTimestamp(sessionRef.current.serverUpdatedAt, doc.updatedAt)) return;
            const info: RemoteAgentNotice = {
              clientName: event.clientName || null,
              toolName: event.toolName || 'update',
              versionId: event.versionId,
            };
            if (sessionRef.current.dirty) {
              showRemoteVersion(doc, info);
              return;
            }
            if (!saverRef.current) return;
            setCv({ __op: 'remoteSync', cv: saverRef.current.takeServerVersion(doc) });
            setRemoteNotice(info);
          })
          .catch(() => {
            // Unreachable: the next save finds the change and asks the user.
          });
      },
      [activeDocumentId, saverRef, sessionRef, setCv, showRemoteVersion]
    ),
  });

  const clearRemoteNotice = useCallback(() => setRemoteNotice(null), []);

  const acceptRemoteUpdate = useCallback(() => {
    if (!pendingRemoteUpdate) return;
    queueRef.current?.cancel();
    markLoaded();
    noteServerVersion(pendingRemoteUpdate.serverUpdatedAt ?? null);
    // Both local copies still hold the edits the user just gave up; they must not come back.
    const record = recordRef.current;
    if (record) {
      const accepted = toCvDetail(record, pendingRemoteUpdate.cv);
      writeLog.confirmed(documentFingerprint(accepted));
      upsertLocalDocument(record);
      writeMirror(accepted);
    }
    setCv({ __op: 'remoteSync', cv: pendingRemoteUpdate.cv });
    setPendingRemoteUpdate(null);
  }, [markLoaded, noteServerVersion, pendingRemoteUpdate, queueRef, setCv, writeLog, writeMirror]);

  const dismissRemoteUpdate = useCallback(() => {
    markLoaded();
    noteServerVersion(pendingRemoteUpdate?.serverUpdatedAt ?? null);
    // This is what the edits replace now; the version before it is somebody else's change.
    const record = recordRef.current;
    if (record) writeLog.opened(documentFingerprint(toCvDetail(record, sessionRef.current.cv)));
    setPendingRemoteUpdate(null);
    queueRef.current?.retry();
  }, [markLoaded, noteServerVersion, pendingRemoteUpdate, queueRef, sessionRef, writeLog]);

  return {
    remoteNotice,
    clearRemoteNotice,
    pendingRemoteUpdate,
    showRemoteVersion,
    acceptRemoteUpdate,
    dismissRemoteUpdate,
  };
}
