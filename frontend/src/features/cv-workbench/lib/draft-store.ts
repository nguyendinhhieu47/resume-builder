/**
 * @file draft-store.ts
 * @description The draft of the open CV in this browser. It is kept with whoever opened the CV.
 */

import type { CvDetail } from '@/contracts/cv.contract';
import { readScopeJson, writeScopeRaw } from '@/lib/workspace/scope-storage';
import { getLocalDocuments, saveLocalDocuments } from '@/lib/workspace/local-documents';
import { applyUnsentPatch } from '@/lib/workspace/local-edits';
import { getWorkspaceScope, WORKSPACE_KEYS, type WorkspaceScope } from '@/lib/workspace/storage';
import { documentFingerprint, type WriteLog } from './document-sync';
import type { DraftRecord } from './draft-recovery';
import type { SaveSession } from './save-session';

/**
 * There is one draft per person. An unsent one of another document may be the only copy of that
 * edit, so it moves to the document's own record before this CV takes its place.
 */
function keepOtherDraft(scope: WorkspaceScope, id: string): void {
  const draft = readScopeJson<DraftRecord | null>(scope, WORKSPACE_KEYS.activeDraft, null);
  if (!draft?.content || draft.id === id || draft.unsent !== true) return;
  const docs = getLocalDocuments(scope);
  const doc = docs.find((item) => item.id === draft.id);
  // A CV that is not a document has no record to move to.
  if (!doc && !draft.serverUpdatedAt) return;
  if (doc?.localEdit && Date.parse(doc.updatedAt) > Date.parse(draft.draftSavedAt ?? '')) return;
  const { title, templateId, designConfig, content, serverUpdatedAt } = draft;
  const next = applyUnsentPatch(draft.id, doc, { title, templateId, designConfig, content, expectedUpdatedAt: serverUpdatedAt });
  if (next) saveLocalDocuments([next, ...docs.filter((item) => item !== doc)], scope);
}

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
  const scope = session.owner.scope();
  keepOtherDraft(scope, draft.id);
  return writeScopeRaw(scope, WORKSPACE_KEYS.activeDraft, JSON.stringify(draft));
}

/**
 * The server has taken this content: a draft that holds exactly that is no longer unsent. Works
 * without the editor, which may be gone by then. `scope` is the part of the browser's data of
 * whoever made the draft.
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
