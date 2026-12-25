/**
 * @file load-document.ts
 * @description Decides which copy of a CV the builder opens: the server's, or edits this browser
 * holds that the server never got.
 */

import type { CvDetail } from '@/contracts/cv.contract';
import { normalizeLegacyPersonalLinks } from '@/lib/resume-presets';
import {
  documentTypeOf,
  fetchServerDocument,
  getLocalDocuments,
  hasActiveClientSession,
  refreshLocalDocument,
  settleLocalEdit,
  toCvDetail,
  type StoredDocumentRecord,
} from '@/lib/workspace-store';
import { createWorkOwner, type WorkOwner } from '@/lib/workspace/work-owner';
import { documentFingerprint, isNewerTimestamp, lastSeenServerVersion } from './document-sync';
import { pickNewerDraft, pickNewestDraft } from './draft-recovery';
import { readDraft, settleStoredDraft } from './draft-store';
import { SAMPLE_CV_DATA } from './sample-data';

export interface LoadedDocument {
  /** Undefined when there is nothing to open. */
  cv?: CvDetail;
  /** The server version the content is based on; null when the server never had it. */
  baseUpdatedAt: string | null;
  /** The content holds edits the server does not have. */
  unsaved: boolean;
  /** The document exists under this id, or should, but no copy could be reached. */
  missing: boolean;
  /** The id is a cover letter's, which must never be opened, and then saved, as a CV. */
  isLetter?: boolean;
  /** It is in the trash: it has to be restored before it is edited. */
  isTrashed?: boolean;
  /** Fingerprints of saves the last visit sent without getting an answer. */
  pendingWrites?: string[];
  /** Fingerprint of the server's content, when the opened content is based on it. */
  baseFingerprint?: string;
  /** The score the server has; undefined when it did not say. */
  storedScore?: number | null;
}

/** Why a document that was found is not opened, if so. */
function refusalOf(doc: StoredDocumentRecord): LoadedDocument | null {
  const refused = { baseUpdatedAt: null, unsaved: false, missing: false };
  if (documentTypeOf(doc) === 'cover_letter') return { ...refused, isLetter: true };
  return doc.deletedAt ? { ...refused, isTrashed: true } : null;
}

export async function loadBuilderDocument(input: {
  docId?: string;
  initialCv?: CvDetail;
  /** The copy the page fetched on the server. */
  initialDocument?: StoredDocumentRecord;
  /** Whose copies of it are looked for, also while they are signed out. */
  owner?: WorkOwner;
}): Promise<LoadedDocument> {
  const { docId, initialCv, initialDocument, owner = createWorkOwner() } = input;
  const draft = readDraft(owner.scope(), docId);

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

  const unsent = getLocalDocuments(owner.scope()).find((d) => d.id === docId && d.localEdit);
  const ofRecord = unsent?.localEdit?.pendingWrites;
  const ofDraft = draft?.id === docId ? draft.pendingWrites : undefined;
  const pendingWrites = ofDraft && ofRecord ? [...ofRecord, ...ofDraft] : (ofDraft ?? ofRecord);
  /** `record` is what the server has, or had when this browser last asked. */
  const recover = (record: StoredDocumentRecord, storedScore?: number | null): LoadedDocument => {
    const refusal = refusalOf(record);
    if (refusal) return refusal;
    const stored = toCvDetail(record);
    const mine = unsent && toCvDetail(unsent);
    // It had arrived, and only the answer was lost.
    if (owner.access() === 'open') settleStoredDraft(docId, documentFingerprint(stored), stored.updatedAt, { scope: owner.scope() });
    if (mine && owner.access() === 'open' && documentFingerprint(mine) === documentFingerprint(stored)) {
      settleLocalEdit(docId, stored.updatedAt);
    }
    const picked = pickNewestDraft(stored, [
      draft,
      mine && {
        ...mine,
        draftSavedAt: unsent.updatedAt,
        serverUpdatedAt: unsent.localEdit?.serverUpdatedAt,
        pendingWrites: ofRecord,
        unsent: true,
      },
    ]);
    return {
      cv: normalizeLegacyPersonalLinks(picked.cv),
      baseUpdatedAt: picked.baseUpdatedAt,
      unsaved: picked.useLocal,
      missing: false,
      pendingWrites,
      baseFingerprint: picked.baseUpdatedAt === stored.updatedAt ? documentFingerprint(stored) : undefined,
      storedScore,
    };
  };

  // The page already fetched this document, so do not fetch it again; but going back in the
  // browser can bring a page older than our last save.
  if (
    initialDocument?.id === docId &&
    !isNewerTimestamp(lastSeenServerVersion(docId), initialDocument.updatedAt)
  ) {
    return recover(initialDocument, initialDocument.atsScore);
  }

  const fetched = hasActiveClientSession()
    ? await fetchServerDocument(docId).catch(() => null)
    : null;
  if (fetched) {
    if (owner.access() === 'open') refreshLocalDocument(fetched);
    return recover(fetched, fetched.atsScore);
  }

  const local = getLocalDocuments(owner.scope()).find((d) => d.id === docId);
  if (local) {
    if (!local.localEdit) return recover(local);
    const refusal = refusalOf(local);
    if (refusal) return refusal;
    const stored = toCvDetail(local);
    // Both copies hold edits still to be sent and carry this device's time: the later one.
    const picked = pickNewerDraft(stored, draft && { ...draft, unsent: undefined });
    const draftBase = picked.useLocal ? draft?.serverUpdatedAt : undefined;
    return {
      cv: normalizeLegacyPersonalLinks(picked.cv),
      baseUpdatedAt: draftBase === undefined ? local.localEdit.serverUpdatedAt : draftBase,
      unsaved: picked.useLocal || hasActiveClientSession() || !owner.isGuest,
      missing: false,
      pendingWrites,
    };
  }

  if (draft?.id === docId && draft.content?.personalInfo && draft.serverUpdatedAt !== undefined) {
    // The draft is the only copy this browser can reach.
    return {
      cv: normalizeLegacyPersonalLinks(draft),
      baseUpdatedAt: draft.serverUpdatedAt,
      unsaved: true,
      missing: false,
      pendingWrites,
    };
  }
  return { baseUpdatedAt: null, unsaved: false, missing: true };
}
