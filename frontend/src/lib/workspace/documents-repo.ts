import type { CvContent, CvVersionSnapshot, DesignConfig } from '@/contracts/cv.contract';
import type { CoverLetterContent } from '@/contracts/cover-letter.contract';
import { ApiError, apiClient } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { findDocumentMove, resolveMigratedDocumentId } from './document-moves';
import {
  getLocalDocuments,
  holdDocuments,
  refreshLocalDocument,
  saveLocalDocuments,
  startContentSave,
  upsertLocalDocument,
} from './local-documents';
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
  makeSlug,
  readClientUserCookie,
  type StoredDocumentRecord,
  type StoredDocumentSummary,
} from './types';
import { checkAuthor, createWorkOwner } from './work-owner';

export { serverUpdatedAtOf } from './local-edits';
export {
  getLocalDocuments,
  refreshLocalDocument,
  saveLocalDocuments,
  settleLocalEdit,
  upsertLocalDocument,
} from './local-documents';


export async function fetchWorkspaceDocuments(includeTrash = false): Promise<StoredDocumentRecord[]> {
  if (hasActiveClientSession()) {
    const wasRegistered = hasRegisteredSession();
    const holder = holdDocuments(createWorkOwner());
    try {
      const data = await apiClient<{ items: StoredDocumentRecord[] }>(
        `/documents${includeTrash ? '?trash=true' : ''}`,
        { cache: 'no-store' }
      );
      if (Array.isArray(data.items)) {
        if (!includeTrash && holder.isCurrent()) {
          const allLocal = getLocalDocuments();
          const localActive = allLocal.filter((d) => !d.deletedAt);
          if (data.items.length === 0 && isGuestSession() && localActive.length > 0) {
            return localActive;
          }
          const trashedLocal = allLocal.filter((d) => Boolean(d.deletedAt));
          saveLocalDocuments([...keepUnsentEdits(data.items, localActive), ...trashedLocal]);
        }
        return data.items;
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        if (wasRegistered) {
          throw err;
        }
        await ensureSession();
        if (hasActiveClientSession()) {
          const retry = await apiClient<{ items: StoredDocumentRecord[] }>(
            `/documents${includeTrash ? '?trash=true' : ''}`,
            { cache: 'no-store' }
          );
          if (Array.isArray(retry.items)) {
            return retry.items;
          }
        }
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
      if (Array.isArray(data.items)) return data.items;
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
export async function fetchWorkspaceDocumentById(id: string): Promise<StoredDocumentRecord | null> {
  const docId = resolveMigratedDocumentId(id);
  if (hasActiveClientSession()) {
    const holder = holdDocuments(createWorkOwner());
    try {
      const doc = await fetchServerDocument(docId);
      if (holder.isCurrent()) refreshLocalDocument(doc);
      return doc;
    } catch {
      // Fall through to local mirror
    }
  }
  return getLocalDocuments().find((d) => d.id === docId) ?? null;
}

export async function createWorkspaceDocument(params: {
  docType: 'resume' | 'cover_letter';
  title: string;
  templateId?: string;
  linkedResumeId?: string | null;
  designConfig?: DesignConfig;
  content: CvContent | CoverLetterContent;
}): Promise<StoredDocumentRecord> {
  const slug = makeSlug(params.title);
  const owner = createWorkOwner();
  await ensureSession();
  checkAuthor(owner);

  if (hasActiveClientSession()) {
    const wasRegistered = hasRegisteredSession();
    const requestBody = {
      docType: params.docType,
      linkedResumeId: params.linkedResumeId ?? null,
      title: params.title,
      slug,
      templateId: params.templateId ?? 'harvard-ats-clean',
      designConfig: params.designConfig ?? {},
      content: params.content,
    };
    // One key per user action: the 401 re-send and the transport retry reuse it.
    const idempotencyKey = crypto.randomUUID();
    const send = async () => {
      const holder = holdDocuments(owner);
      const created = await apiClient<StoredDocumentRecord>('/documents', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: requestBody,
      });
      return holder.isCurrent() ? upsertLocalDocument(created) : created;
    };
    try {
      return await send();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401 && !wasRegistered) {
          await ensureSession();
          checkAuthor(owner);
          if (hasActiveClientSession()) return send();
        }
        throw err;
      }
      // Fall through to local mirror only when network is offline
    }
  }

  const now = new Date().toISOString();
  const user = readClientUserCookie();
  const localDoc: StoredDocumentRecord = {
    id: crypto.randomUUID(),
    docType: params.docType,
    ownerUsername: user?.username || 'guest',
    linkedResumeId: params.linkedResumeId ?? null,
    title: params.title,
    slug,
    templateId: params.templateId ?? 'harvard-ats-clean',
    status: 'draft',
    atsScore: null,
    designConfig: params.designConfig,
    content: params.content,
    isPublic: false,
    hasSharePassword: false,
    viewCount: 0,
    downloadCount: 0,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
    localEdit: { serverUpdatedAt: null },
  };
  return upsertLocalDocument(localDoc);
}

export type WorkspaceDocumentPatch = Partial<{
  title: string;
  slug: string;
  templateId: string;
  status: 'draft' | 'published' | 'archived';
  atsScore: number | null;
  designConfig: DesignConfig;
  content: CvContent | CoverLetterContent;
  isPublic: boolean;
  sharePassword: string;
  /** The server version the change is based on; null: compare, but no version is known. */
  expectedUpdatedAt: string | null;
}>;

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
  /**
   * For a caller that lets the server take the change unchecked: the server version it was made
   * on, remembered when the change stays in this browser.
   */
  basedOn?: string;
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
  const move = findDocumentMove(id);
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
    const basedOn = move ? undefined : options?.basedOn;
    const next = applyUnsentPatch(
      targetId,
      existing,
      basedOn && change.expectedUpdatedAt === undefined
        ? { ...change, expectedUpdatedAt: basedOn }
        : change
    );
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

export async function updateWorkspaceDocument(
  id: string,
  patch: WorkspaceDocumentPatch,
  options?: DocumentSaveOptions
): Promise<StoredDocumentRecord | null> {
  return (await saveWorkspaceDocument(id, patch, options)).document;
}

export async function softDeleteWorkspaceDocument(id: string): Promise<void> {
  await ensureSession();
  if (hasActiveClientSession()) {
    try {
      await apiClient(`/documents/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch {
      // Mirror deletion locally even if offline
    }
  }
  const now = new Date().toISOString();
  saveLocalDocuments(
    getLocalDocuments().map((d) => (d.id === id ? { ...d, deletedAt: now, updatedAt: now } : d))
  );
}

export async function restoreWorkspaceDocument(id: string): Promise<void> {
  await ensureSession();
  if (hasActiveClientSession()) {
    try {
      await apiClient(`/documents/${encodeURIComponent(id)}/restore`, { method: 'POST' });
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        throw err;
      }
      // Mirror restore locally even if offline
    }
  }
  const now = new Date().toISOString();
  saveLocalDocuments(
    getLocalDocuments().map((d) => (d.id === id ? { ...d, deletedAt: null, updatedAt: now } : d))
  );
}

export async function duplicateWorkspaceDocument(id: string): Promise<StoredDocumentRecord | null> {
  await ensureSession();
  if (hasActiveClientSession()) {
    try {
      const dup = await apiClient<StoredDocumentRecord>(
        `/documents/${encodeURIComponent(id)}/duplicate`,
        { method: 'POST', headers: { 'Idempotency-Key': crypto.randomUUID() } }
      );
      return upsertLocalDocument(dup);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        throw err;
      }
      // Fall through to local mirror
    }
  }

  const orig = getLocalDocuments().find((d) => d.id === id);
  if (!orig) return null;
  const now = new Date().toISOString();
  const copyTitle = `${orig.title} (Copy)`;
  return upsertLocalDocument({
    ...orig,
    id: crypto.randomUUID(),
    title: copyTitle,
    slug: makeSlug(copyTitle),
    isPublic: false,
    viewCount: 0,
    downloadCount: 0,
    createdAt: now,
    updatedAt: now,
    localEdit: { serverUpdatedAt: null },
  });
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
