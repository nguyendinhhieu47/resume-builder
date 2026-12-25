/**
 * @file local-edits.ts
 * @description Records in this browser that hold a change the server does not have. Such a change
 * exists nowhere else, so nothing here drops one because of its time: clocks differ, and the
 * server's copy also moves on without it (a rename, somebody else's save).
 */

import { readScopedJson, WORKSPACE_KEYS, writeScopedJson } from './storage.ts';
import { makeSlug, NO_DESIGN, type StoredDocumentRecord, type WorkspaceDocumentPatch } from './types.ts';

/** Never the version of a real document, so the server refuses the save and the user is asked. */
export const UNKNOWN_SERVER_VERSION = '1970-01-01T00:00:00.000Z';

/** The `updatedAt` the server gave this record, or null when the server never had it. */
export function serverUpdatedAtOf(doc: StoredDocumentRecord): string | null {
  return doc.localEdit ? doc.localEdit.serverUpdatedAt : doc.updatedAt;
}

/**
 * The server's record, still holding what the user changed here and could not send. It stays
 * based on the version it was edited from, so sending it later makes the server compare.
 * `sent` is a partial change the server just took: that part is no longer unsent.
 */
export function withUnsentEdit(
  server: StoredDocumentRecord,
  mine: StoredDocumentRecord | undefined,
  sent: WorkspaceDocumentPatch = {}
): StoredDocumentRecord {
  if (!mine?.localEdit) return server;
  return {
    ...server,
    title: sent.title === undefined ? mine.title : server.title,
    templateId: sent.templateId === undefined ? mine.templateId : server.templateId,
    designConfig: sent.designConfig === undefined ? mine.designConfig : server.designConfig,
    content: mine.content,
    updatedAt: mine.updatedAt,
    localEdit: mine.localEdit,
  };
}

/** The server's list, still holding this browser's unsent changes. */
export function keepUnsentEdits(
  items: StoredDocumentRecord[],
  local: StoredDocumentRecord[]
): StoredDocumentRecord[] {
  const byId = new Map(local.map((d) => [d.id, d]));
  return items.map((item) => withUnsentEdit(item, byId.get(item.id)));
}

/** A record for a document this browser has no copy of; the server fills in the rest later. */
function recordFromContent(
  id: string,
  content: StoredDocumentRecord['content'],
  now: string
): StoredDocumentRecord {
  const isResume = 'personalInfo' in content;
  return {
    id,
    docType: isResume ? 'resume' : 'cover_letter',
    title: '',
    slug: makeSlug(''),
    templateId: 'harvard-ats-clean',
    status: 'draft',
    atsScore: null,
    content,
    isPublic: false,
    hasSharePassword: false,
    viewCount: 0,
    downloadCount: 0,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
    localEdit: { serverUpdatedAt: null },
  };
}

/** The record with a change the server did not take, or null when there is nothing to put it on. */
export function applyUnsentPatch(
  id: string,
  existing: StoredDocumentRecord | undefined,
  patch: WorkspaceDocumentPatch
): StoredDocumentRecord | null {
  const now = new Date().toISOString();
  const target = existing ?? (patch.content ? recordFromContent(id, patch.content, now) : null);
  if (!target) return null;
  return {
    ...target,
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    ...(patch.slug !== undefined ? { slug: patch.slug } : {}),
    ...(patch.templateId !== undefined ? { templateId: patch.templateId } : {}),
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.atsScore !== undefined ? { atsScore: patch.atsScore } : {}),
    ...(patch.designConfig !== undefined ? { designConfig: patch.designConfig } : {}),
    ...(patch.content !== undefined ? { content: patch.content } : {}),
    ...(patch.isPublic !== undefined ? { isPublic: patch.isPublic } : {}),
    ...(patch.sharePassword !== undefined
      ? { hasSharePassword: patch.sharePassword.length > 0 }
      : {}),
    updatedAt: now,
    // The list can be newer than what was edited: another tab may have refreshed it.
    localEdit: {
      serverUpdatedAt:
        patch.expectedUpdatedAt === undefined
          ? serverUpdatedAtOf(target)
          : patch.expectedUpdatedAt,
      ...(target.localEdit?.create ? { create: target.localEdit.create } : {}),
      ...(target.localEdit?.pendingWrites ? { pendingWrites: target.localEdit.pendingWrites } : {}),
    },
  };
}

export interface StoredDraft {
  id?: string;
  draftSavedAt?: string;
  unsent?: boolean;
}

/** What a CV's draft holds of its text, and where that comes from. */
type DraftText = Pick<StoredDocumentRecord, 'title' | 'templateId' | 'designConfig' | 'content'> & {
  serverUpdatedAt?: string | null;
  pendingWrites?: string[];
};

/** The record of a CV with the text of its unsent draft. */
export function draftAsEdit(id: string, existing: StoredDocumentRecord | undefined, draft: DraftText): StoredDocumentRecord {
  // The draft is the whole CV, so one without a design has none.
  const { title, templateId, designConfig = NO_DESIGN, content, serverUpdatedAt, pendingWrites } = draft;
  const patch = { title, templateId, designConfig, content, expectedUpdatedAt: serverUpdatedAt };
  // There is always one: the draft has a content.
  const next = applyUnsentPatch(id, existing, patch)!;
  return pendingWrites ? { ...next, localEdit: { ...next.localEdit!, pendingWrites } } : next;
}

/**
 * A rename outside the editor also belongs in the editor's unsent draft, or opening that would
 * undo it. Which of the two copies is the newer one stays as it was: the other lacks edits.
 */
export function patchUnsentDraft(
  before: StoredDocumentRecord | undefined,
  after: StoredDocumentRecord,
  patch: WorkspaceDocumentPatch
): void {
  const draft = readScopedJson<StoredDraft | null>(WORKSPACE_KEYS.activeDraft, null);
  if (draft?.id !== after.id || !draft.unsent) return;
  const isNewer =
    !before?.localEdit || Date.parse(draft.draftSavedAt ?? '') >= Date.parse(before.updatedAt);
  writeScopedJson(WORKSPACE_KEYS.activeDraft, {
    ...draft,
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    ...(patch.templateId !== undefined ? { templateId: patch.templateId } : {}),
    ...(patch.designConfig !== undefined ? { designConfig: patch.designConfig } : {}),
    ...(isNewer && after.localEdit ? { draftSavedAt: after.updatedAt } : {}),
  });
}
