/**
 * @file document-actions.ts
 * @description What a person does to a stored document from a list. With a session an action is
 * done when the server has confirmed it, and otherwise rejects and changes nothing here. A
 * document the server does not have is changed in this browser, the only place it is.
 */

import { ApiError, apiClient } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { resolveMigratedDocumentId } from './document-moves';
import {
  getLocalDocuments,
  holdDocuments,
  refreshLocalDocument,
  saveLocalDocuments,
  upsertLocalDocument,
} from './local-documents';
import { applyUnsentPatch, patchUnsentDraft } from './local-edits';
import { isOnlyHere, isUnanswered, sendNewDocument } from './new-documents';
import { hasActiveClientSession, makeSlug, type StoredDocumentRecord } from './types';
import { checkAuthor, createWorkOwner, type WorkOwner } from './work-owner';

interface Target {
  id: string;
  /** This browser's record, when the server does not have the document. */
  onlyHere: StoredDocumentRecord | undefined;
  owner: WorkOwner;
}

/** Runs an action for whoever is here; for a guest whose session ran out, once more as the next. */
async function act<T>(listedId: string, action: (target: Target) => Promise<T>): Promise<T> {
  const owner = createWorkOwner();
  const run = async () => {
    await ensureSession();
    checkAuthor(owner);
    const id = resolveMigratedDocumentId(listedId);
    const local = getLocalDocuments().find((doc) => doc.id === id);
    return action({ id, onlyHere: local && isOnlyHere(local) ? local : undefined, owner });
  };
  try {
    return await run();
  } catch (error) {
    const isExpiredGuest = owner.isGuest && error instanceof ApiError && error.status === 401;
    if (!isExpiredGuest) throw error;
    return run();
  }
}

/** Asks the server and returns its answer, with whether that still belongs in this browser. */
async function ask<T>(owner: WorkOwner, path: string, init: { method: string; body?: unknown; headers?: HeadersInit }) {
  const holder = holdDocuments(owner);
  const answer = await apiClient<T>(`/documents/${path}`, init);
  return { answer, isCurrent: holder.isCurrent() };
}

type Change = (doc: StoredDocumentRecord) => StoredDocumentRecord;

/** Copies what the server has confirmed. The change holds even when this browser is full. */
function mirrorChange(id: string, change: Change): boolean {
  return saveLocalDocuments(getLocalDocuments().map((doc) => (doc.id === id ? change(doc) : doc)));
}

/** Changes a record that is only here, so a change that is not stored did not happen. */
function changeLocal(id: string, change: Change): void {
  if (!mirrorChange(id, change)) throw new Error('The browser could not store the change');
}

const pathOf = (id: string) => encodeURIComponent(id);

export interface StoredAction {
  /** The document's id from now on. */
  id: string;
  /** Whether the server has the change. If not, it is on this device only. */
  isSent: boolean;
}

/** Sends a document that is only here, unless it is out of the server's reach for now. */
async function trySend(id: string, owner: WorkOwner): Promise<StoredAction> {
  const onlyHere = { id, isSent: false };
  if (!hasActiveClientSession()) return onlyHere;
  try {
    const move = await sendNewDocument(id, owner);
    return move ? { id: move.to, isSent: true } : onlyHere;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) throw error;
    return onlyHere;
  }
}

/** The id the server knows a document by. One that is only here is sent first, or this rejects. */
export function serverDocumentId(listedId: string): Promise<string> {
  return act(listedId, async ({ id, onlyHere, owner }) => {
    if (!onlyHere) return id;
    return (await sendNewDocument(id, owner))?.to ?? id;
  });
}

export function softDeleteWorkspaceDocument(listedId: string): Promise<void> {
  return act(listedId, async ({ id: localId, onlyHere, owner }) => {
    let id = localId;
    let isOnServer = !onlyHere;
    if (onlyHere?.localEdit?.create?.body && hasActiveClientSession()) {
      // It was sent and no answer came, or it is on its way: the server may have it.
      try {
        id = (await sendNewDocument(id, owner))?.to ?? id;
        isOnServer = true;
      } catch (error) {
        if (isUnanswered(error)) throw error;
      }
    }
    const now = new Date().toISOString();
    const trash: Change = (doc) => ({ ...doc, deletedAt: now, updatedAt: now });
    if (!isOnServer) return changeLocal(id, trash);
    const { isCurrent } = await ask(owner, pathOf(id), { method: 'DELETE' });
    if (isCurrent) mirrorChange(id, trash);
  });
}

/** One that was only here is sent when that is possible. */
export function restoreWorkspaceDocument(listedId: string): Promise<StoredAction> {
  return act(listedId, async ({ id, onlyHere, owner }) => {
    if (onlyHere) {
      changeLocal(id, (doc) => ({ ...doc, deletedAt: null, updatedAt: new Date().toISOString() }));
      return trySend(id, owner);
    }
    const { answer, isCurrent } = await ask<StoredDocumentRecord>(owner, `${pathOf(id)}/restore`, { method: 'POST' });
    if (isCurrent) {
      mirrorChange(id, (doc) => ({ ...doc, deletedAt: null }));
      if (answer.id === id && answer.content) refreshLocalDocument(answer);
    }
    return { id, isSent: true };
  });
}

export function renameWorkspaceDocument(listedId: string, title: string): Promise<StoredAction> {
  return act(listedId, async ({ id, onlyHere, owner }) => {
    if (onlyHere) {
      const next = applyUnsentPatch(id, onlyHere, { title });
      if (next) {
        changeLocal(id, () => next);
        patchUnsentDraft(onlyHere, next, { title });
      }
      return trySend(id, owner);
    }
    const { answer, isCurrent } = await ask<StoredDocumentRecord>(owner, pathOf(id), { method: 'PATCH', body: { title } });
    if (isCurrent) refreshLocalDocument(answer, { title });
    return { id, isSent: true };
  });
}

/**
 * Stores the score of a CV and nothing else: no edit is kept here when it fails. The server
 * refuses it when the CV has changed since `expectedUpdatedAt`. Returns the new version.
 */
export async function saveDocumentScore(id: string, atsScore: number, expectedUpdatedAt: string): Promise<string | null> {
  const body = { atsScore, expectedUpdatedAt };
  const { answer, isCurrent } = await ask<StoredDocumentRecord>(createWorkOwner(), pathOf(id), { method: 'PATCH', body });
  if (!isCurrent) return null;
  refreshLocalDocument(answer);
  return answer.updatedAt;
}

export function duplicateWorkspaceDocument(listedId: string): Promise<StoredDocumentRecord> {
  return act(listedId, async ({ id: localId, onlyHere, owner }) => {
    if (onlyHere && !hasActiveClientSession()) return duplicateHere(onlyHere);
    const id = onlyHere ? ((await sendNewDocument(localId, owner))?.to ?? localId) : localId;
    const { answer, isCurrent } = await ask<StoredDocumentRecord>(owner, `${pathOf(id)}/duplicate`, {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
    });
    return isCurrent ? upsertLocalDocument(answer) : answer;
  });
}

function duplicateHere(original: StoredDocumentRecord): StoredDocumentRecord {
  const now = new Date().toISOString();
  const title = `${original.title} (Copy)`;
  const copy: StoredDocumentRecord = {
    ...original,
    id: crypto.randomUUID(),
    title,
    slug: makeSlug(title),
    isPublic: false,
    viewCount: 0,
    downloadCount: 0,
    createdAt: now,
    updatedAt: now,
    localEdit: { serverUpdatedAt: null, create: { key: crypto.randomUUID() } },
  };
  if (!saveLocalDocuments([copy, ...getLocalDocuments()])) throw new Error('The browser could not store the copy');
  return copy;
}
