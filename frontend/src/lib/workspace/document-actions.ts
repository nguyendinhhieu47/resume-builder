/**
 * @file document-actions.ts
 * @description What a person does to a stored document from a list. With a session an action is
 * done when the server has confirmed it, and otherwise rejects and changes nothing here. A
 * document the server does not have is changed in this browser, the only place it is.
 */

import type { ZodType } from 'zod';

import { ApiError, apiClient } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { DocumentAnswer } from './answers';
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
}

/**
 * Runs an action for the `owner`, who has the list open, and rejects when they are not here any
 * more; for a guest whose session ran out, once more as the next.
 */
async function act<T>(listedId: string, owner: WorkOwner, action: (target: Target) => Promise<T>): Promise<T> {
  const run = async () => {
    await ensureSession();
    checkAuthor(owner);
    const id = resolveMigratedDocumentId(listedId);
    const local = getLocalDocuments().find((doc) => doc.id === id);
    return action({ id, onlyHere: local && isOnlyHere(local) ? local : undefined });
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
async function ask<T>(
  owner: WorkOwner,
  path: string,
  init: { method: string; body?: unknown; headers?: HeadersInit; schema?: ZodType<T> },
) {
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
    if (!move) return onlyHere;
    // It can be there without the change, which was made after it was first sent.
    const isEdited = getLocalDocuments().some((doc) => doc.id === move.to && doc.localEdit);
    return { id: move.to, isSent: !isEdited };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) throw error;
    return onlyHere;
  }
}

/** The id the server knows a document by. One that is only here is sent first, or this rejects. */
export function serverDocumentId(listedId: string, owner = createWorkOwner()): Promise<string> {
  return act(listedId, owner, async ({ id, onlyHere }) => {
    if (!onlyHere) return id;
    return (await sendNewDocument(id, owner))?.to ?? id;
  });
}

export function softDeleteWorkspaceDocument(listedId: string, owner = createWorkOwner()): Promise<void> {
  return act(listedId, owner, async ({ id: localId, onlyHere }) => {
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
export function restoreWorkspaceDocument(listedId: string, owner = createWorkOwner()): Promise<StoredAction> {
  return act(listedId, owner, async ({ id, onlyHere }) => {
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

export function renameWorkspaceDocument(listedId: string, title: string, owner = createWorkOwner()): Promise<StoredAction> {
  return act(listedId, owner, async ({ id, onlyHere }) => {
    if (onlyHere) {
      const next = applyUnsentPatch(id, onlyHere, { title });
      if (next) {
        changeLocal(id, () => next);
        patchUnsentDraft(onlyHere, next, { title });
      }
      return trySend(id, owner);
    }
    const { answer, isCurrent } = await ask(owner, pathOf(id), {
      method: 'PATCH',
      body: { title },
      schema: DocumentAnswer,
    });
    if (isCurrent) refreshLocalDocument(answer, { title });
    return { id, isSent: true };
  });
}

export function duplicateWorkspaceDocument(listedId: string, owner = createWorkOwner()): Promise<StoredDocumentRecord> {
  return act(listedId, owner, async ({ id: localId, onlyHere }) => {
    if (onlyHere && !hasActiveClientSession()) return duplicateHere(onlyHere);
    const id = onlyHere ? ((await sendNewDocument(localId, owner))?.to ?? localId) : localId;
    const { answer, isCurrent } = await ask(owner, `${pathOf(id)}/duplicate`, {
      schema: DocumentAnswer,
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
