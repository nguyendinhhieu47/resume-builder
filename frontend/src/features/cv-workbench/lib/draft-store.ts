/**
 * @file draft-store.ts
 * @description The draft of the open CV in this browser. It is kept with whoever opened the CV.
 */

import type { CvDetail } from '@/contracts/cv.contract';
import { readScopeCopies, writeScopeRaw, type ScopeCopy } from '@/lib/workspace/scope-storage';
import { completeCvContent } from '@/lib/workspace/complete-content';
import { getLocalDocuments, saveLocalDocuments } from '@/lib/workspace/local-documents';
import { draftAsEdit } from '@/lib/workspace/local-edits';
import { toCvDetail } from '@/lib/workspace/seed-data';
import { writeWithSpareRoom } from '@/lib/workspace/spare-room';
import { isTakingLong } from '@/lib/workspace/slow-save';
import { goesWithTab } from '@/lib/workspace/tab-only';
import {
  getWorkspaceScope,
  registerWorkspaceCleanupHook,
  WORKSPACE_KEYS,
  type WorkspaceScope,
} from '@/lib/workspace/storage';
import { documentFingerprint, type WriteLog } from './document-sync';
import type { DraftRecord } from './draft-recovery';
import type { SaveSession } from './save-session';

/**
 * Unsent drafts, by the prefix of their author's data, that had to make room and found no place
 * again. Only this page has them, also after the builder was left: until one has a place, no save
 * counts as done and closing the page warns.
 */
const stranded = new Map<string, { scope: WorkspaceScope; draft: DraftRecord }>();
registerWorkspaceCleanupHook((whose, { isElsewhere }) => {
  if (whose === 'everyone' || !isElsewhere) stranded.clear();
});

function warnOfStranded(event: BeforeUnloadEvent): void {
  const isLost = [...stranded.values()].filter(({ scope }) => !hasPlaceForDrafts(scope)).length > 0;
  if (isLost) event.preventDefault();
  else window.removeEventListener('beforeunload', warnOfStranded);
}

function strand(scope: WorkspaceScope, draft: DraftRecord): void {
  stranded.set(scope.prefix, { scope, draft });
  window.addEventListener('beforeunload', warnOfStranded);
}

/** The newest first. More than one only when a tab has its own, see `readScopeCopies`. */
function storedDrafts(scope: WorkspaceScope): Array<ScopeCopy & { draft: DraftRecord }> {
  const timeOf = ({ draftSavedAt }: DraftRecord) => Date.parse(draftSavedAt ?? '') || 0;
  return readScopeCopies(scope, WORKSPACE_KEYS.activeDraft)
    .flatMap((copy) => {
      try {
        const draft = JSON.parse(copy.raw) as DraftRecord | null;
        if (!draft) return [];
        // It may be of an old version, or of a CV that was stored in parts.
        return [{ ...copy, draft: draft.content ? { ...draft, content: completeCvContent(draft.content) } : draft }];
      } catch {
        return [];
      }
    })
    .sort((a, b) => timeOf(b.draft) - timeOf(a.draft));
}

/** The draft to open the document with; without an id that of a CV which is not a document yet. */
export function readDraft(scope: WorkspaceScope, docId?: string): DraftRecord | null {
  const held = stranded.get(scope.prefix)?.draft;
  if (held && held.id === docId) return held;
  const drafts = storedDrafts(scope).map(({ draft }) => draft);
  return drafts.find((draft) => draft.id === docId) ?? drafts[0] ?? null;
}

/** Stores an unsent edit with its document's own record. `false` when that has no room. */
function storeAsEdit(scope: WorkspaceScope, draft: DraftRecord): boolean {
  const docs = getLocalDocuments(scope);
  const doc = docs.find((item) => item.id === draft.id);
  // A CV that is not a document has no record to move to.
  if (!doc && !draft.serverUpdatedAt) return true;
  if (doc?.localEdit && Date.parse(doc.updatedAt) > Date.parse(draft.draftSavedAt ?? '')) return true;
  return saveLocalDocuments([draftAsEdit(draft.id, doc, draft), ...docs.filter((item) => item !== doc)], scope);
}

/** Whether every draft of this person has a place in the browser, now that there may be room. */
export function hasPlaceForDrafts(scope: WorkspaceScope): boolean {
  const held = stranded.get(scope.prefix)?.draft;
  if (!held) return true;
  const isPlaced =
    storeAsEdit(scope, held) ||
    (storedDrafts(scope).length === 0 && writeScopeRaw(scope, WORKSPACE_KEYS.activeDraft, JSON.stringify(held)));
  if (isPlaced) stranded.delete(scope.prefix);
  return isPlaced;
}

/**
 * There is one draft per person. An unsent one of another document may be the only copy of that
 * edit, so it moves to the document's own record before this CV takes its place. `false` when it
 * has to stay where it is.
 */
function keepOtherDraft(scope: WorkspaceScope, id: string): boolean {
  // Opened again, the held one is what the CV on screen was made from.
  if (stranded.get(scope.prefix)?.draft.id !== id && !hasPlaceForDrafts(scope)) return false;
  return storedDrafts(scope).every(({ draft, raw, rewrite }) => {
    if (!draft.content || draft.id === id || draft.unsent !== true) return true;
    // While the draft is still there: until this is stored, it can be the only copy.
    if (storeAsEdit(scope, draft)) return true;
    rewrite(null);
    if (storeAsEdit(scope, draft)) return true;
    if (!rewrite(raw)) strand(scope, draft);
    return false;
  });
}

/** Returns whether the browser kept it. */
export function writeDraft(session: SaveSession, writeLog: WriteLog, cv: CvDetail): boolean {
  if (!session.hydrated || cv === session.clearedCv) return false;
  const draft: DraftRecord = {
    ...cv,
    // Loading a sample or importing gives the content another id; it is still this document.
    id: session.documentId ?? cv.id,
    draftSavedAt: new Date().toISOString(),
    pendingWrites: writeLog.pending(),
    serverUpdatedAt: session.serverUpdatedAt,
    unsent: !writeLog.isConfirmed(documentFingerprint(cv)),
    unreached: session.isUnreached,
  };
  const scope = session.owner.scope();
  if (!keepOtherDraft(scope, draft.id)) return false;
  const raw = JSON.stringify(draft);
  const write = () => writeScopeRaw(scope, WORKSPACE_KEYS.activeDraft, raw);
  if (!write() && !(draft.unsent && writeWithSpareRoom(scope, write))) return false;
  if (stranded.get(scope.prefix)?.draft.id === draft.id) stranded.delete(scope.prefix);
  return true;
}

/** Whether the document's own record holds this very text as an edit to be sent. */
function isInRecord(scope: WorkspaceScope, { documentId }: SaveSession, cv: CvDetail): boolean {
  const record = getLocalDocuments(scope).find((doc) => doc.id === documentId && doc.localEdit);
  return Boolean(record) && documentFingerprint(toCvDetail(record!)) === documentFingerprint(cv);
}

/** Whether closing the page would lose text of the open CV. */
export function isOnlyOnPage(session: SaveSession, writeLog: WriteLog): boolean {
  const { owner, cv, clearedCv, dirty } = session;
  if (!session.hydrated || cv === clearedCv) return false;
  if (owner.access() === 'discarded') return true;
  if (!dirty) return false;
  const isKept = writeDraft(session, writeLog, cv) || isInRecord(owner.scope(), session, cv);
  return !isKept || goesWithTab(owner, session.isUnreached || isTakingLong(session.sendingSince));
}

/**
 * The server has taken this content: a draft that holds exactly that is no longer unsent. Works
 * without the editor, which may be gone by then. `scope` is the part of the browser's data of
 * whoever made the draft. A text without a place that is older than the save (`sentAt`) is what
 * the saved one was made from.
 */
export function settleStoredDraft(
  docId: string,
  fingerprint: string,
  serverUpdatedAt: string | null,
  { scope = getWorkspaceScope(), sentAt = 0 }: { scope?: WorkspaceScope; sentAt?: number } = {}
): void {
  const held = stranded.get(scope.prefix)?.draft;
  const isOlder = Date.parse(held?.draftSavedAt ?? '') <= sentAt;
  if (held?.id === docId && (isOlder || documentFingerprint(held) === fingerprint)) stranded.delete(scope.prefix);
  for (const { draft, rewrite } of storedDrafts(scope)) {
    if (draft.id !== docId || !draft.unsent || !draft.content) continue;
    if (documentFingerprint(draft) !== fingerprint) continue;
    const settled: DraftRecord = { ...draft, unsent: false, serverUpdatedAt };
    rewrite(JSON.stringify(settled));
  }
}
