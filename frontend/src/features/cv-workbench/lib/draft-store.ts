/**
 * @file draft-store.ts
 * @description The draft of the open CV in this browser. It is kept with whoever opened the CV.
 */

import type { CvDetail } from '@/contracts/cv.contract';
import { readScopeJson, writeScopeRaw } from '../../../lib/workspace/scope-storage.ts';
import { getWorkspaceScope, WORKSPACE_KEYS } from '../../../lib/workspace/storage.ts';
import { documentFingerprint, type WriteLog } from './document-sync.ts';
import type { DraftRecord } from './draft-recovery.ts';
import type { SaveSession } from './save-session.ts';

/** Returns whether the browser kept it. */
export function writeDraft(session: SaveSession, writeLog: WriteLog, cv: CvDetail): boolean {
  const isDocument = session.hydrated && !session.loadFailed;
  if (!isDocument || cv === session.clearedCv) return false;
  const draft: DraftRecord = {
    ...cv,
    // Loading a sample or importing gives the content another id; it is still this document.
    id: session.documentId ?? cv.id,
    draftSavedAt: new Date().toISOString(),
    pendingWrites: writeLog.pending(),
    serverUpdatedAt: session.serverUpdatedAt,
    unsent: !writeLog.isConfirmed(documentFingerprint(cv)),
  };
  return writeScopeRaw(session.owner.scope(), WORKSPACE_KEYS.activeDraft, JSON.stringify(draft));
}

/**
 * Works without the editor, which may be gone by then. The server has taken this content: a draft that holds exactly that is no longer unsent. `scope`
 * is the part of the browser's data of whoever made the draft.
 */
export function settleStoredDraft(
  docId: string,
  fingerprint: string,
  serverUpdatedAt: string | null,
  scope = getWorkspaceScope()
): void {
  const draft = readScopeJson<DraftRecord | null>(scope, WORKSPACE_KEYS.activeDraft, null);
  if (draft?.id !== docId || !draft.unsent || !draft.content) return;
  if (documentFingerprint(draft) !== fingerprint) return;
  const settled: DraftRecord = { ...draft, unsent: false, serverUpdatedAt };
  writeScopeRaw(scope, WORKSPACE_KEYS.activeDraft, JSON.stringify(settled));
}
