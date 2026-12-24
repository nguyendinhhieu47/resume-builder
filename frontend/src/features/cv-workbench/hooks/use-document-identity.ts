'use client';

import { useCallback, useEffect, type RefObject } from 'react';
import {
  findDocumentMove,
  moveDocumentScopedData,
  subscribeDocumentMoves,
} from '@/lib/workspace-store';
import type { WorkOwner } from '@/lib/workspace/work-owner';
import { isNewerTimestamp, rememberServerVersion } from '../lib/document-sync';
import type { SaveSession } from '../lib/save-session';

/** Where versions and the job description of a CV without an id are kept until it gets one. */
export const UNSAVED_DOCUMENT_KEY = 'unsaved';

interface UseDocumentIdentityInput {
  sessionRef: RefObject<SaveSession>;
  setActiveDocumentId: (id: string) => void;
  openVersions: (docId: string, owner: WorkOwner) => void;
  renameTargetJd: (docId: string) => void;
}

/** Which document the editor has open, and which server version of it the content is based on. */
export function useDocumentIdentity(input: UseDocumentIdentityInput) {
  const { sessionRef, setActiveDocumentId, openVersions, renameTargetJd } = input;

  const noteServerVersion = useCallback(
    (updatedAt: string | null) => {
      const session = sessionRef.current;
      if (!isNewerTimestamp(updatedAt, session.serverUpdatedAt)) return;
      session.serverUpdatedAt = updatedAt;
      if (session.documentId && updatedAt) rememberServerVersion(session.documentId, updatedAt);
    },
    [sessionRef]
  );

  /**
   * The CV got its first id, or a guest import gave it another one: everything follows.
   * `serverUpdatedAt` is the server version it became.
   */
  const adoptDocumentId = useCallback(
    (nextId: string, serverUpdatedAt: string | null) => {
      const session = sessionRef.current;
      const prevId = session.documentId;
      if (prevId === nextId) return;
      moveDocumentScopedData(prevId ?? UNSAVED_DOCUMENT_KEY, nextId, serverUpdatedAt);
      session.documentId = nextId;
      session.serverUpdatedAt = null;
      noteServerVersion(serverUpdatedAt);
      if (session.hydratedDocumentId !== null) session.hydratedDocumentId = nextId;
      renameTargetJd(nextId);
      openVersions(nextId, session.owner);
      setActiveDocumentId(nextId);
      if (!session.mounted) return;
      const url = new URL(window.location.href);
      if (prevId !== undefined && url.searchParams.get('id') !== prevId) return;
      url.searchParams.set('id', nextId);
      window.history.replaceState(
        window.history.state,
        '',
        `${url.pathname}${url.search}${url.hash}`
      );
    },
    [noteServerVersion, openVersions, renameTargetJd, sessionRef, setActiveDocumentId]
  );

  /** Takes over the id an import gave this CV, also when another tab ran the import. */
  const followDocumentMove = useCallback(() => {
    const { documentId } = sessionRef.current;
    const move = documentId === undefined ? null : findDocumentMove(documentId);
    if (move) adoptDocumentId(move.to, move.updatedAt);
  }, [adoptDocumentId, sessionRef]);

  // Any part of the page can start a session and with it the import, not only a save.
  useEffect(() => subscribeDocumentMoves(followDocumentMove), [followDocumentMove]);

  return { noteServerVersion, adoptDocumentId, followDocumentMove };
}
