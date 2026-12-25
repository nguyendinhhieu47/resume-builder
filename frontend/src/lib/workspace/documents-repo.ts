/**
 * @file documents-repo.ts
 * @description Reads and saves the documents of whoever is here: on the server when it answers,
 * otherwise in this browser. Next to it: `create-document` and `new-documents` make documents and
 * send those the server does not have, `document-actions` is what a person does in a list,
 * `local-documents` and `local-edits` are this browser's records and their unsent changes.
 * Components import all of them from `@/lib/workspace-store`.
 */

import type { CvVersionSnapshot } from '@/contracts/cv.contract';
import { ApiError, apiClient } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { findDocumentMove, resolveMigratedDocumentId, waitForDocumentMove } from './document-moves';
import { isSentElsewhere } from './handover-note';
import {
  getLocalDocuments,
  holdDocuments,
  refreshLocalDocument,
  saveLocalDocuments,
  startContentSave,
  upsertLocalDocument,
} from './local-documents';
import {
  GUEST_MAX_DOCUMENTS,
  isOnlyHere,
  isSameText,
  isUnanswered,
  sendNewDocument,
  sendNewDocuments,
} from './new-documents';
import {
  applyUnsentPatch,
  keepUnsentEdits,
  patchUnsentDraft,
  UNKNOWN_SERVER_VERSION,
} from './local-edits';
import {
  hasActiveClientSession,
  hasRegisteredSession,
  isGuestSession,
  type StoredDocumentRecord,
  type StoredDocumentSummary,
  type WorkspaceDocumentPatch,
} from './types';
import { checkAuthor, createWorkOwner, type WorkOwner } from './work-owner';

/**
 * The server answers, so what it does not have yet is sent now. What it still does not take stays
 * here and in the list. `before` are the ids that were here when the server was asked.
 */
async function joinWithLocal(
  serverItems: StoredDocumentRecord[],
  before: ReadonlySet<string>
): Promise<StoredDocumentRecord[]> {
  const holder = holdDocuments(createWorkOwner());
  const room = isGuestSession() ? GUEST_MAX_DOCUMENTS - serverItems.length : Infinity;
  await sendNewDocuments(room);
  if (!holder.isCurrent()) return serverItems;

  const listed = new Set(serverItems.map((d) => d.id));
  const local = getLocalDocuments();
  const active = local.filter((d) => !d.deletedAt);
  // Sent just now, made here meanwhile, or still only here.
  const others = active.filter((d) => !listed.has(d.id) && (isOnlyHere(d) || !before.has(d.id)));
  // Edited here and gone from the server: the text exists nowhere else.
  const orphans = active.filter((d) => !listed.has(d.id) && !others.includes(d) && d.localEdit);
  // The server had it already, without what was sent after the list was read.
  const newer = new Map(active.filter((d) => !before.has(d.id)).map((d) => [d.id, d]));
  const items = serverItems.map((item) => newer.get(item.id) ?? item);
  // With the unsent edits, so that the list does not go back to a title the person has changed.
  const shown = [...others, ...keepUnsentEdits(items, active)];
  // A document the server lists is not in the trash, whatever an old copy here says.
  const trashed = local.filter((d) => d.deletedAt && !listed.has(d.id));
  saveLocalDocuments([...shown, ...orphans, ...trashed]);
  return shown;
}

/** The server's trash with what was trashed here and never reached the server. */
function joinWithLocalTrash(serverItems: StoredDocumentRecord[]): StoredDocumentRecord[] {
  const listed = new Set(serverItems.map((d) => d.id));
  const onlyHere = getLocalDocuments().filter((d) => d.deletedAt && !listed.has(d.id) && isOnlyHere(d));
  return [...onlyHere, ...serverItems];
}

async function listFromServer(includeTrash: boolean): Promise<StoredDocumentRecord[] | null> {
  const holder = holdDocuments(createWorkOwner());
  // Another list may send a document while this one is on its way.
  const before = new Set(getLocalDocuments().map((d) => d.id));
  const { items } = await apiClient<{ items: StoredDocumentRecord[] }>(
    `/documents${includeTrash ? '?trash=true' : ''}`,
    { cache: 'no-store' }
  );
  if (!Array.isArray(items)) return null;
  if (!holder.isCurrent()) return items;
  return includeTrash ? joinWithLocalTrash(items) : joinWithLocal(items, before);
}

export async function fetchWorkspaceDocuments(includeTrash = false): Promise<StoredDocumentRecord[]> {
  if (hasActiveClientSession()) {
    const wasRegistered = hasRegisteredSession();
    try {
      const items = await listFromServer(includeTrash);
      if (items) return items;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        if (wasRegistered) throw err;
        await ensureSession();
        const items = hasActiveClientSession() ? await listFromServer(includeTrash) : null;
        if (items) return items;
      }
      // Fall through to local mirror when offline
    }
  }
  const all = getLocalDocuments();
  return includeTrash ? all.filter((d) => Boolean(d.deletedAt)) : all.filter((d) => !d.deletedAt);
}

/**
 * Lightweight active-document list for pickers that never read CV content.
 * Does not touch the local mirror (summaries must not overwrite full records).
 */
export async function fetchWorkspaceDocumentSummaries(): Promise<StoredDocumentSummary[]> {
  if (hasActiveClientSession()) {
    try {
      const data = await apiClient<{ items: StoredDocumentSummary[] }>('/documents?view=summary', {
        cache: 'no-store',
      });
      if (Array.isArray(data.items)) {
        const listed = new Set(data.items.map((d) => d.id));
        const isMissing = (d: StoredDocumentRecord) => !d.deletedAt && !listed.has(d.id) && isOnlyHere(d);
        return [...getLocalDocuments().filter(isMissing), ...data.items];
      }
    } catch {
      // Fall through to local mirror when offline
    }
  }
  return getLocalDocuments().filter((d) => !d.deletedAt);
}

/** The server's copy, not written to the local mirror. Rejects when the server cannot give it. */
export function fetchServerDocument(id: string): Promise<StoredDocumentRecord> {
  return apiClient<StoredDocumentRecord>(`/documents/${encodeURIComponent(id)}`, {
    cache: 'no-store',
  });
}

/**
 * The server's copy, or this browser's when the server cannot be reached. Unsent changes stay in
 * the local record (`localEdit`); the caller decides what to do when there are both.
 */
export async function fetchWorkspaceDocumentById(
  id: string,
  owner: WorkOwner = createWorkOwner()
): Promise<StoredDocumentRecord | null> {
  const docId = resolveMigratedDocumentId(id);
  if (hasActiveClientSession()) {
    const holder = holdDocuments(owner);
    try {
      const doc = await fetchServerDocument(docId);
      if (holder.isCurrent()) refreshLocalDocument(doc);
      return doc;
    } catch {
      // Fall through to local mirror
    }
  }
  return getLocalDocuments(owner.scope()).find((d) => d.id === docId) ?? null;
}

export interface DocumentSaveResult {
  document: StoredDocumentRecord | null;
  /** The id that was saved; another one than asked for after a guest import. */
  documentId: string;
  /** `local`: the server did not take the change, only this browser may have it. */
  source: 'server' | 'local';
  /** For `local`: whether the browser really kept the change. */
  stored: boolean;
  hasSession: boolean;
  /** For `local`: the server's answer, or null when none came. */
  httpStatus: number | null;
}

export interface DocumentSaveOptions {
  keepalive?: boolean;
}

/** Saves a change and says where it ended up. Rejects when the server refuses it. */
export async function saveWorkspaceDocument(
  id: string,
  patch: WorkspaceDocumentPatch,
  options?: DocumentSaveOptions
): Promise<DocumentSaveResult> {
  const owner = createWorkOwner();
  // The unload/keepalive path must fire immediately; never await a session refresh there.
  if (!options?.keepalive) await ensureSession();
  checkAuthor(owner);
  let move = findDocumentMove(id);
  if (!move && !options?.keepalive && isSentElsewhere(id) && !getLocalDocuments().some((d) => d.id === id)) {
    move = await waitForDocumentMove(id);
    checkAuthor(owner);
  }
  const targetId = move?.to ?? id;
  // A timestamp known for the old id says nothing about the imported copy; its own one does.
  const change =
    move && patch.expectedUpdatedAt !== undefined
      ? { ...patch, expectedUpdatedAt: move.updatedAt }
      : patch;
  const savesContent = patch.content !== undefined;
  const isNewest = savesContent ? startContentSave(targetId) : () => false;
  const holder = holdDocuments(owner);
  const keepLocally = (): { document: StoredDocumentRecord | null; stored: boolean } => {
    const scope = holder.scope();
    // A smaller change is not worth keeping for somebody who is gone.
    if (!scope || (!savesContent && !holder.isCurrent())) return { document: null, stored: false };
    const docs = getLocalDocuments(scope);
    const existing = docs.find((d) => d.id === targetId);
    const next = applyUnsentPatch(targetId, existing, change);
    if (!next) return { document: null, stored: false };
    const stored = saveLocalDocuments(
      existing ? docs.map((d) => (d === existing ? next : d)) : [next, ...docs],
      scope
    );
    if (!savesContent) patchUnsentDraft(existing, next, patch);
    return { document: next, stored };
  };
  const hasSession = hasActiveClientSession();
  let httpStatus: number | null = null;
  const mine = hasSession ? getLocalDocuments().find((d) => d.id === targetId) : undefined;
  if (mine && isOnlyHere(mine)) {
    // Kept first, so that it is what gets sent. A page that closes has no time for a new document.
    const kept = keepLocally();
    try {
      const sent = options?.keepalive ? null : await sendNewDocument(targetId, owner);
      const document = sent && getLocalDocuments().find((d) => d.id === sent.to);
      // Another tab can have sent it, or put its list over this one, without this change.
      if (document && kept.document && !isSameText(document, kept.document)) {
        return saveWorkspaceDocument(id, patch, options);
      }
      if (document) {
        const source = document.localEdit ? 'local' : 'server';
        return { document, documentId: sent.to, source, stored: true, hasSession, httpStatus };
      }
    } catch (err) {
      if (!isUnanswered(err)) throw err;
      if (err instanceof ApiError) httpStatus = err.status;
    }
    return { documentId: targetId, source: 'local', hasSession, httpStatus, ...kept };
  }
  if (hasSession) {
    try {
      const updated = await apiClient<StoredDocumentRecord>(
        `/documents/${encodeURIComponent(targetId)}`,
        {
          method: 'PATCH',
          body:
            change.expectedUpdatedAt === null
              ? { ...change, expectedUpdatedAt: UNKNOWN_SERVER_VERSION }
              : change,
          keepalive: options?.keepalive,
        }
      );
      if (holder.isCurrent()) {
        // Sending the content sends every unsent change with it.
        if (savesContent && isNewest()) upsertLocalDocument(updated);
        // An older save that lands late says nothing about the edit made after it.
        else refreshLocalDocument(updated, savesContent ? undefined : patch);
      }
      return {
        document: updated,
        documentId: targetId,
        source: 'server',
        stored: true,
        hasSession,
        httpStatus,
      };
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.status === 400 ||
          err.status === 401 ||
          err.status === 403 ||
          err.status === 404 ||
          err.status === 409)
      ) {
        if (savesContent && isNewest()) keepLocally();
        throw err;
      }
      if (err instanceof ApiError) httpStatus = err.status;
      // Fall through to local mirror when offline
    }
  }

  const local = { documentId: targetId, source: 'local', hasSession, httpStatus } as const;
  // A newer save of the same document already took care of its own, later content.
  if (savesContent && !isNewest()) return { ...local, document: null, stored: false };
  return { ...local, ...keepLocally() };
}

/**
 * Stores the score of a CV and nothing else: no edit is kept here when it fails. The server
 * refuses it when the CV has changed since `expectedUpdatedAt`. Returns the new version.
 */
export async function saveDocumentScore(
  id: string,
  atsScore: number,
  expectedUpdatedAt: string
): Promise<string | null> {
  const holder = holdDocuments(createWorkOwner());
  const answer = await apiClient<StoredDocumentRecord>(`/documents/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { atsScore, expectedUpdatedAt },
  });
  if (!holder.isCurrent()) return null;
  refreshLocalDocument(answer);
  return answer.updatedAt;
}

export async function restoreDocumentVersionRemote(
  docId: string,
  versionId: string
): Promise<StoredDocumentRecord> {
  const restored = await apiClient<StoredDocumentRecord>(
    `/documents/${encodeURIComponent(docId)}/versions/${encodeURIComponent(versionId)}/restore`,
    { method: 'POST' }
  );
  return refreshLocalDocument(restored);
}

export async function fetchDocumentVersionsRemote(docId: string): Promise<CvVersionSnapshot[]> {
  const data = await apiClient<{ items: CvVersionSnapshot[] }>(
    `/documents/${encodeURIComponent(docId)}/versions`,
    { cache: 'no-store' }
  );
  return Array.isArray(data.items) ? data.items : [];
}
