import type { CvContent, CvVersionSnapshot, DesignConfig } from '@/contracts/cv.contract';
import type { CoverLetterContent } from '@/contracts/cover-letter.contract';
import { ApiError, apiClient } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import {
  hasActiveClientSession,
  makeSlug,
  readClientUserCookie,
  readLocalJson,
  writeLocalJson,
  type StoredDocumentRecord,
} from './types';

const DOCS_KEY = 'ezcv_documents_v1';

export function getLocalDocuments(): StoredDocumentRecord[] {
  const parsed = readLocalJson<unknown>(DOCS_KEY, []);
  return Array.isArray(parsed) ? (parsed as StoredDocumentRecord[]) : [];
}

export function saveLocalDocuments(docs: StoredDocumentRecord[]): void {
  writeLocalJson(DOCS_KEY, docs);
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
    try {
      const data = await apiClient<{ items: StoredDocumentRecord[] }>(
        `/documents${includeTrash ? '?trash=true' : ''}`,
        { cache: 'no-store' }
      );
      if (Array.isArray(data.items)) {
        if (!includeTrash) {
          const trashedLocal = getLocalDocuments().filter((d) => Boolean(d.deletedAt));
          saveLocalDocuments([...data.items, ...trashedLocal]);
        }
        return data.items;
      }
    } catch {
      // Fall through to local mirror when offline
    }
  }
  const all = getLocalDocuments();
  return includeTrash ? all.filter((d) => Boolean(d.deletedAt)) : all.filter((d) => !d.deletedAt);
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
    try {
      const created = await apiClient<StoredDocumentRecord>('/documents', {
        method: 'POST',
        body: {
          docType: params.docType,
          linkedResumeId: params.linkedResumeId ?? null,
          title: params.title,
          slug,
          templateId: params.templateId ?? 'harvard-ats-clean',
          designConfig: params.designConfig ?? {},
          content: params.content,
        },
      });
      return upsertLocalDocument(created);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        throw err;
      }
      // Fall through to local mirror when offline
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
  };
  return upsertLocalDocument(localDoc);
}

export async function updateWorkspaceDocument(
  id: string,
  patch: Partial<{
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
  }>,
  options?: { keepalive?: boolean }
): Promise<StoredDocumentRecord | null> {
  await ensureSession();
  if (hasActiveClientSession()) {
    try {
      const updated = await apiClient<StoredDocumentRecord>(
        `/documents/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: patch,
          keepalive: options?.keepalive,
        }
      );
      return upsertLocalDocument(updated);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.status === 409)) {
        throw err;
      }
      // Fall through to local mirror when offline
    }
  }

  const existing = getLocalDocuments().find((d) => d.id === id);
  if (!existing) return null;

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
          sharePasswordPlain: patch.sharePassword,
        }
      : {}),
    updatedAt: new Date().toISOString(),
  };
  return upsertLocalDocument(next);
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
        { method: 'POST' }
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
