import type { CvContent, CvVersionSnapshot, DesignConfig } from '@/contracts/cv.contract';
import type { CoverLetterContent } from '@/contracts/cover-letter.contract';
import { ApiError, apiClient } from '@/lib/api-client';
import { ensureSession, resolveMigratedDocumentId } from '@/lib/auth/ensure-session';
import {
  hasActiveClientSession,
  hasRegisteredSession,
  isGuestSession,
  makeSlug,
  readClientUserCookie,
  type StoredDocumentRecord,
  type StoredDocumentSummary,
} from './types';
import {
  isGuestOwnedDocument,
  readScopedJson,
  WORKSPACE_KEYS,
  writeScopedJson,
} from './storage';

const LEGACY_DOCS_KEY = 'ezcv_documents_v1';

export function getLocalDocuments(): StoredDocumentRecord[] {
  const parsed = readScopedJson<unknown>(WORKSPACE_KEYS.documents, []);
  let docs = Array.isArray(parsed) ? (parsed as StoredDocumentRecord[]) : [];

  if (!hasRegisteredSession()) {
    if (typeof window !== 'undefined') {
      try {
        const legacyRaw = window.localStorage.getItem(LEGACY_DOCS_KEY);
        if (legacyRaw) {
          const legacyParsed = JSON.parse(legacyRaw) as unknown;
          window.localStorage.removeItem(LEGACY_DOCS_KEY);
          if (Array.isArray(legacyParsed)) {
            const guestLegacy = (legacyParsed as StoredDocumentRecord[]).filter((d) =>
              isGuestOwnedDocument(d)
            );
            if (guestLegacy.length > 0) {
              const seen = new Set(docs.map((d) => d.id));
              const merged = [...docs, ...guestLegacy.filter((d) => !seen.has(d.id))];
              writeScopedJson(WORKSPACE_KEYS.documents, merged);
              docs = merged;
            }
          }
        }
      } catch {
        // Ignore malformed legacy storage
      }
    }
    return docs.filter((d) => isGuestOwnedDocument(d));
  }

  return docs;
}

/** Returns false when the browser could not store the list. */
export function saveLocalDocuments(docs: StoredDocumentRecord[]): boolean {
  return writeScopedJson(WORKSPACE_KEYS.documents, docs);
}

/** The `updatedAt` the server gave this record, or null when the server never had it. */
export function serverUpdatedAtOf(doc: StoredDocumentRecord): string | null {
  return doc.localEdit ? doc.localEdit.serverUpdatedAt : doc.updatedAt;
}

/** The server's records, except where this browser holds a later change it could not send. */
function keepUnsentEdits(
  items: StoredDocumentRecord[],
  local: StoredDocumentRecord[]
): StoredDocumentRecord[] {
  const unsent = new Map(local.filter((d) => d.localEdit).map((d) => [d.id, d]));
  return items.map((item) => {
    const mine = unsent.get(item.id);
    return mine && Date.parse(mine.updatedAt) > Date.parse(item.updatedAt) ? mine : item;
  });
}

export function upsertLocalDocument(doc: StoredDocumentRecord): StoredDocumentRecord {
  const docs = getLocalDocuments();
  const idx = docs.findIndex((d) => d.id === doc.id);
  const next = idx >= 0 ? docs.map((d, i) => (i === idx ? doc : d)) : [doc, ...docs];
  saveLocalDocuments(next);
  return doc;
}

export async function fetchWorkspaceDocuments(includeTrash = false): Promise<StoredDocumentRecord[]> {
  if (hasActiveClientSession()) {
    const wasRegistered = hasRegisteredSession();
    try {
      const data = await apiClient<{ items: StoredDocumentRecord[] }>(
        `/documents${includeTrash ? '?trash=true' : ''}`,
        { cache: 'no-store' }
      );
      if (Array.isArray(data.items)) {
        if (!includeTrash) {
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

export async function fetchWorkspaceDocumentById(id: string): Promise<StoredDocumentRecord | null> {
  if (hasActiveClientSession()) {
    try {
      const doc = await apiClient<StoredDocumentRecord>(`/documents/${encodeURIComponent(id)}`, {
        cache: 'no-store',
      });
      return upsertLocalDocument(doc);
    } catch {
      // Fall through to local mirror
    }
  }
  return getLocalDocuments().find((d) => d.id === id) ?? null;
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
  await ensureSession();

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
    try {
      const created = await apiClient<StoredDocumentRecord>('/documents', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: requestBody,
      });
      return upsertLocalDocument(created);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401 && !wasRegistered) {
          await ensureSession();
          if (hasActiveClientSession()) {
            const retried = await apiClient<StoredDocumentRecord>('/documents', {
              method: 'POST',
              headers: { 'Idempotency-Key': idempotencyKey },
              body: requestBody,
            });
            return upsertLocalDocument(retried);
          }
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
    atsScore: params.docType === 'resume' ? 80 : null,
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
  expectedUpdatedAt: string;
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

/** Saves a change and says where it ended up. Rejects when the server refuses it. */
export async function saveWorkspaceDocument(
  id: string,
  patch: WorkspaceDocumentPatch,
  options?: { keepalive?: boolean }
): Promise<DocumentSaveResult> {
  // The unload/keepalive path must fire immediately; never await a session refresh there.
  if (!options?.keepalive) await ensureSession();
  const targetId = resolveMigratedDocumentId(id);
  const hasSession = hasActiveClientSession();
  let httpStatus: number | null = null;
  if (hasSession) {
    // A timestamp known for the old id says nothing about the imported copy.
    const body = targetId === id ? patch : { ...patch, expectedUpdatedAt: undefined };
    try {
      const updated = await apiClient<StoredDocumentRecord>(
        `/documents/${encodeURIComponent(targetId)}`,
        {
          method: 'PATCH',
          body,
          keepalive: options?.keepalive,
        }
      );
      return {
        document: upsertLocalDocument(updated),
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
        throw err;
      }
      if (err instanceof ApiError) httpStatus = err.status;
      // Fall through to local mirror when offline
    }
  }

  const local = { documentId: targetId, source: 'local', hasSession, httpStatus } as const;
  const docs = getLocalDocuments();
  const existing = docs.find((d) => d.id === targetId);
  if (!existing) return { ...local, document: null, stored: false };

  const next: StoredDocumentRecord = {
    ...existing,
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    ...(patch.slug !== undefined ? { slug: patch.slug } : {}),
    ...(patch.templateId !== undefined ? { templateId: patch.templateId } : {}),
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.atsScore !== undefined ? { atsScore: patch.atsScore } : {}),
    ...(patch.designConfig !== undefined ? { designConfig: patch.designConfig } : {}),
    ...(patch.content !== undefined ? { content: patch.content } : {}),
    ...(patch.isPublic !== undefined ? { isPublic: patch.isPublic } : {}),
    ...(patch.sharePassword !== undefined
      ? {
          hasSharePassword: patch.sharePassword.length > 0,
        }
      : {}),
    updatedAt: new Date().toISOString(),
    localEdit: { serverUpdatedAt: serverUpdatedAtOf(existing) },
  };
  const stored = saveLocalDocuments(docs.map((d) => (d === existing ? next : d)));
  return { ...local, document: next, stored };
}

export async function updateWorkspaceDocument(
  id: string,
  patch: WorkspaceDocumentPatch,
  options?: { keepalive?: boolean }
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
  return upsertLocalDocument(restored);
}

export async function fetchDocumentVersionsRemote(docId: string): Promise<CvVersionSnapshot[]> {
  const data = await apiClient<{ items: CvVersionSnapshot[] }>(
    `/documents/${encodeURIComponent(docId)}/versions`,
    { cache: 'no-store' }
  );
  return Array.isArray(data.items) ? data.items : [];
}
