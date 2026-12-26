/**
 * @file new-documents.ts
 * @description Documents the server does not have yet: made without a connection, or by a guest
 * before there was a session, or refused because a guest has no room for more. They stay in this
 * browser and in the list until the server has taken them under an id of its own.
 */

import { ApiError, apiClient } from '@/lib/api-client';
import { canonicalJson } from '@/lib/payload-fingerprint';
import { DocumentAnswer, DocumentListAnswer } from './answers';
import { findDocumentMove, recordDocumentMoves, resolveMigratedDocumentId, type DocumentMove } from './document-moves';
import { getLocalDocuments, holdDocuments, saveLocalDocuments } from './local-documents';
import { LOCAL_MIGRATED_KEY, moveDocumentScopedData } from './storage';
import { readClientUserCookie, type NewDocumentBody, type StoredDocumentRecord } from './types';
import { checkAuthor, createWorkOwner, type WorkOwner } from './work-owner';

/** What the server lets a guest have. */
export const GUEST_MAX_DOCUMENTS = 5;

/** Whether what this browser holds for the guest `id` was looked through for new documents. */
export function isImportedFor(id: string): boolean {
  try {
    return window.localStorage.getItem(LOCAL_MIGRATED_KEY) === id;
  } catch {
    return false;
  }
}

/** Whether the server does not have this document, at least not for whoever is here. */
export const isOnlyHere = (doc: StoredDocumentRecord): boolean => isOnlyHereFor(doc, readClientUserCookie());

export function isOnlyHereFor(
  doc: StoredDocumentRecord,
  user: { id: string; isAnonymous?: boolean } | null
): boolean {
  // The server's own records say whose they are by id; those made here say it with a name.
  const isMadeHere = Boolean(doc.ownerUsername) && !doc.userId && !doc.localEdit?.serverUpdatedAt;
  const isNew = Boolean(doc.localEdit?.create) || isMadeHere;
  if (!user) return true;
  if (!user.isAnonymous) return isNew;
  // The documents of a guest whose session ran out go on with the next guest.
  if (doc.userId && doc.userId !== user.id) return true;
  return isNew || (!doc.userId && !isImportedFor(user.id));
}

/** Whether the server may still have taken it: ask again with the same key and the same body. */
export function isUnanswered(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  return [429, 502, 503, 504].includes(error.status) || error.code === 'IDEMPOTENCY_IN_PROGRESS';
}

type Texts = Pick<NewDocumentBody, 'title' | 'templateId' | 'content'> & {
  designConfig?: NewDocumentBody['designConfig'];
};
const textsOf = ({ title, templateId, designConfig, content }: Texts) => ({
  title,
  templateId,
  designConfig: designConfig ?? {},
  content,
});
export const isSameText = (a: Texts, b: Texts) => canonicalJson(textsOf(a)) === canonicalJson(textsOf(b));

const findLocal = (id: string) => getLocalDocuments().find((doc) => doc.id === id);

/** The CV a letter belongs to, by the id the server knows; null while it does not know it. */
function serverLinkOf(doc: Pick<StoredDocumentRecord, 'linkedResumeId'>): string | null {
  if (!doc.linkedResumeId) return null;
  const id = resolveMigratedDocumentId(doc.linkedResumeId);
  const linked = findLocal(id);
  return linked && isOnlyHere(linked) ? null : id;
}

function bodyOf(doc: StoredDocumentRecord): NewDocumentBody {
  return {
    docType: doc.docType || 'resume',
    linkedResumeId: serverLinkOf(doc),
    slug: doc.slug || '',
    ...textsOf({ ...doc, title: doc.title || 'Untitled Resume', templateId: doc.templateId || 'harvard-ats-clean' }),
  };
}

export function postNewDocument(key: string, body: NewDocumentBody): Promise<StoredDocumentRecord> {
  return apiClient('/documents', {
    schema: DocumentAnswer,
    method: 'POST',
    headers: { 'Idempotency-Key': key },
    body,
  });
}

/** Writes down what is sent, so that a lost answer can be asked for again. */
function remember(id: string, create: { key: string; body?: NewDocumentBody }): void {
  const docs = getLocalDocuments();
  if (!docs.some((doc) => doc.id === id)) return;
  const mark = (doc: StoredDocumentRecord) => ({ ...doc, localEdit: { serverUpdatedAt: null, create } });
  saveLocalDocuments(docs.map((doc) => (doc.id === id ? mark(doc) : doc)));
}

/**
 * A slug is made with its document, so the one that has it here is most likely this document: an
 * answer was lost, and the key it would be asked for again with is another account's or too old.
 */
async function findCreated(body: NewDocumentBody): Promise<StoredDocumentRecord | undefined> {
  const { items } = await apiClient('/documents', { schema: DocumentListAnswer, cache: 'no-store' });
  const isIt = (doc: StoredDocumentRecord) => doc.slug === body.slug && doc.docType === body.docType;
  return items.find((doc) => isIt(doc) && isSameText({ ...body, title: body.title.trim() }, doc));
}

/** Creates it on the server and returns the server's record with the body that was taken. */
async function createOnServer(doc: StoredDocumentRecord, isCurrent: () => boolean) {
  const earlier = doc.localEdit?.create;
  const body = bodyOf(doc);
  const tries = [
    { key: earlier?.key ?? crypto.randomUUID(), body: earlier?.body ?? body },
    // The server keeps a refusal under its key, so another body or another try needs a new one.
    ...(earlier?.body ? [{ key: crypto.randomUUID(), body }] : []),
    ...(doc.linkedResumeId ? [{ key: crypto.randomUUID(), body: { ...body, linkedResumeId: null } }] : []),
  ];
  for (;;) {
    const attempt = tries.shift()!;
    remember(doc.id, attempt);
    try {
      return { record: await postNewDocument(attempt.key, attempt.body), sent: attempt.body };
    } catch (error) {
      if (!isCurrent() || isUnanswered(error)) throw error;
      const { status, code } = error as ApiError;
      if (code === 'SLUG_TAKEN' && attempt.body.slug) {
        const created = await findCreated(attempt.body);
        if (created) return { record: created, sent: attempt.body };
        if (!isCurrent()) throw error;
        // The server makes one of its own.
        tries.unshift({ key: crypto.randomUUID(), body: { ...attempt.body, slug: '' } });
        continue;
      }
      const isWorthAnother = status === 404 || code === 'IDEMPOTENCY_KEY_REUSED';
      if (tries.length > 0 && isWorthAnother) continue;
      remember(doc.id, { key: crypto.randomUUID() });
      throw error;
    }
  }
}

/** Puts the server's document in the place of the local one, with what was changed meanwhile. */
function takeServerId(id: string, server: StoredDocumentRecord, sent: Texts): StoredDocumentRecord {
  const docs = getLocalDocuments();
  const mine = docs.find((doc) => doc.id === id);
  const isEdited = mine && !isSameText(mine, sent);
  const next: StoredDocumentRecord = isEdited
    ? {
        ...server,
        title: mine.title,
        templateId: mine.templateId,
        designConfig: mine.designConfig,
        content: mine.content,
        updatedAt: mine.updatedAt,
        localEdit: { serverUpdatedAt: server.updatedAt },
      }
    : server;
  const others = docs
    .filter((doc) => doc.id !== server.id || doc.id === id)
    .map((doc) => (doc.linkedResumeId === id ? { ...doc, linkedResumeId: server.id } : doc));
  saveLocalDocuments(mine ? others.map((doc) => (doc.id === id ? next : doc)) : [next, ...others]);
  moveDocumentScopedData(id, server.id, server.updatedAt);
  // Last: an open editor takes over the new id while it is told.
  recordDocumentMoves([{ id, to: server.id, updatedAt: server.updatedAt }]);
  return next;
}

async function send(id: string, owner: WorkOwner): Promise<DocumentMove | null> {
  const doc = findLocal(id);
  if (!doc || !isOnlyHere(doc)) return findDocumentMove(id);
  const holder = holdDocuments(owner);

  const { record, sent } = await createOnServer(doc, holder.isCurrent);
  // Written down with its key: whoever it belongs to gets the same answer when they are back.
  if (!holder.isCurrent()) return null;

  let server = record;
  let taken: Texts = sent;
  const now = findLocal(id);
  if (now && !isSameText(now, sent)) {
    // Edited since it was first sent. If this fails, it is an unsent edit like any other.
    const { title, ...texts } = textsOf(now);
    const patch = { ...texts, ...(title.trim() ? { title } : null), expectedUpdatedAt: record.updatedAt };
    try {
      server = await apiClient(`/documents/${encodeURIComponent(record.id)}`, {
        schema: DocumentAnswer,
        method: 'PATCH',
        body: patch,
      });
      taken = now;
    } catch {
      // Kept as unsent below.
    }
    if (!holder.isCurrent()) return null;
  }
  takeServerId(id, server, taken);
  return findDocumentMove(id);
}

const sending = new Map<string, Promise<DocumentMove | null>>();

/**
 * One tab after the other: two at once could send different texts under the same key, which the
 * server refuses. The second finds the document sent.
 */
async function sendAlone(id: string, owner: WorkOwner): Promise<DocumentMove | null> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (!locks) return send(id, owner);
  return locks.request(`ezcv-send:${id}`, () => {
    checkAuthor(owner);
    return send(id, owner);
  });
}

/**
 * Sends one document that is only here and returns where it is now. Rejects when the server did
 * not take it; it then stays as it is. Null when there is nothing to send.
 */
export async function sendNewDocument(id: string, owner: WorkOwner = createWorkOwner()): Promise<DocumentMove | null> {
  const linked = findLocal(id)?.linkedResumeId;
  const resume = linked ? findLocal(linked) : undefined;
  // Without the CV the letter would lose its link; without the link it is still a letter.
  if (resume && isOnlyHere(resume)) await sendNewDocument(resume.id, owner).catch(() => null);

  const running = sending.get(id);
  if (running) return running;
  const request = sendAlone(id, owner).finally(() => sending.delete(id));
  sending.set(id, request);
  return request;
}

/** What the server answered, but did not take: by id, and whether the person was told. */
const refused = new Map<string, 'new' | 'told'>();

/** The documents the server has refused since the last call. They are still in this browser. */
export function takeRefusedDocuments(): StoredDocumentRecord[] {
  const news = getLocalDocuments().filter((doc) => refused.get(doc.id) === 'new' && isOnlyHere(doc));
  news.forEach((doc) => refused.set(doc.id, 'told'));
  return news;
}

/** Whether the next document would fare no better: no answer, nobody signed in, or no room. */
const isForAll = (error: unknown) =>
  isUnanswered(error) || (error as ApiError).status === 401 || (error as ApiError).code === 'GUEST_QUOTA_EXCEEDED';

/** Sends up to `limit` documents that are only here. What cannot be sent now stays. */
export async function sendNewDocuments(limit = Infinity): Promise<void> {
  const owner = createWorkOwner();
  let left = limit;
  const waiting = getLocalDocuments().filter((doc) => !doc.deletedAt && doc.content && isOnlyHere(doc));
  // The CVs first: a letter needs the new id of the one it belongs to.
  const letters = waiting.filter((doc) => doc.docType === 'cover_letter');
  for (const { id } of [...waiting.filter((doc) => doc.docType !== 'cover_letter'), ...letters]) {
    if (left <= 0 || owner.access() !== 'open') return;
    try {
      await sendNewDocument(id, owner);
      left -= 1;
      refused.delete(id);
    } catch (error) {
      if (isForAll(error)) return;
      if (!refused.has(id)) refused.set(id, 'new');
    }
  }
}

/**
 * Takes over, for a guest who has just got a session, what this browser holds: from before there
 * was one, or from a guest whose session ran out.
 */
export async function importGuestDocuments(guestId: string): Promise<void> {
  if (isImportedFor(guestId)) return;
  const docs = getLocalDocuments();
  const isStored = saveLocalDocuments(
    docs.map((doc) => {
      if (!isOnlyHere(doc)) return doc;
      const { userId: _otherGuest, ...own } = doc;
      void _otherGuest;
      return { ...own, localEdit: { serverUpdatedAt: null, create: doc.localEdit?.create ?? { key: crypto.randomUUID() } } };
    })
  );
  if (isStored) {
    try {
      window.localStorage.setItem(LOCAL_MIGRATED_KEY, guestId);
    } catch {
      // Looked through again the next time.
    }
  }
  await sendNewDocuments(GUEST_MAX_DOCUMENTS);
}
