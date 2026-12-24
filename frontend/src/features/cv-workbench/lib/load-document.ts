/**
 * @file load-document.ts
 * @description Decides which copy of a CV the builder opens: the server's, or edits this browser
 * holds that the server never got.
 */

import type { CvDetail } from '@/contracts/cv.contract';
import { normalizeLegacyPersonalLinks } from '@/lib/resume-presets';
import {
  fetchWorkspaceDocumentById,
  getLocalDocuments,
  hasActiveClientSession,
  readScopedJson,
  toCvDetail,
  WORKSPACE_KEYS,
} from '@/lib/workspace-store';
import { isNewerTimestamp, lastSeenServerVersion } from './document-sync';
import { pickNewestDraft, type DraftRecord } from './draft-recovery';
import { SAMPLE_CV_DATA } from './sample-data';

export interface LoadedDocument {
  /** Undefined when there is nothing to open; the builder then shows its starter content. */
  cv?: CvDetail;
  /** The server version the content is based on; null when the server never had it. */
  baseUpdatedAt: string | null;
  /** The content holds edits the server does not have. */
  unsaved: boolean;
  /** The document exists under this id, or should, but no copy could be reached. */
  missing: boolean;
}

export async function loadBuilderDocument(input: {
  docId?: string;
  initialCv?: CvDetail;
  /** The copy the page fetched on the server. */
  initialDocument?: CvDetail;
}): Promise<LoadedDocument> {
  const { docId, initialCv, initialDocument } = input;
  const draft = readScopedJson<DraftRecord | null>(WORKSPACE_KEYS.activeDraft, null);

  if (!docId) {
    if (!draft?.content?.personalInfo) return { baseUpdatedAt: null, unsaved: false, missing: false };
    const withTemplate =
      initialCv?.templateId && initialCv.templateId !== SAMPLE_CV_DATA.templateId
        ? { ...draft, templateId: initialCv.templateId }
        : draft;
    return {
      cv: normalizeLegacyPersonalLinks(withTemplate),
      baseUpdatedAt: null,
      unsaved: false,
      missing: false,
    };
  }

  // Read before any fetch: loading the server copy replaces this record.
  const unsent = getLocalDocuments().find((d) => d.id === docId && d.localEdit);
  const recover = (stored: CvDetail): LoadedDocument => {
    const picked = pickNewestDraft(stored, [
      draft,
      unsent && {
        ...toCvDetail(unsent, stored),
        draftSavedAt: unsent.updatedAt,
        serverUpdatedAt: unsent.localEdit?.serverUpdatedAt,
      },
    ]);
    return {
      cv: normalizeLegacyPersonalLinks(picked.cv),
      baseUpdatedAt: picked.baseUpdatedAt,
      unsaved: picked.useLocal,
      missing: false,
    };
  };

  // The page already fetched this document, so do not fetch it again; but going back in the
  // browser can bring a page older than our last save.
  if (
    initialDocument?.id === docId &&
    !isNewerTimestamp(lastSeenServerVersion(docId), initialDocument.updatedAt)
  ) {
    return recover(initialDocument);
  }

  const doc = await fetchWorkspaceDocumentById(docId);
  if (doc) {
    const loaded = recover(toCvDetail(doc, initialCv ?? SAMPLE_CV_DATA));
    if (!doc.localEdit) return loaded;
    // The local copy with edits still to be sent; its `updatedAt` is not the server's.
    return {
      ...loaded,
      baseUpdatedAt: doc.localEdit.serverUpdatedAt,
      unsaved: loaded.unsaved || hasActiveClientSession(),
    };
  }

  if (draft?.id === docId && draft.content?.personalInfo && draft.serverUpdatedAt !== undefined) {
    // The draft is the only copy this browser can reach.
    return {
      cv: normalizeLegacyPersonalLinks(draft),
      baseUpdatedAt: draft.serverUpdatedAt,
      unsaved: true,
      missing: false,
    };
  }
  return { baseUpdatedAt: null, unsaved: false, missing: true };
}
