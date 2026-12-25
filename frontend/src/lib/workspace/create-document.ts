/**
 * @file create-document.ts
 * @description Creates a document on the server, or in this browser until the server can take it.
 */

import type { CvContent, DesignConfig } from '@/contracts/cv.contract';
import type { CoverLetterContent } from '@/contracts/cover-letter.contract';
import { ApiError } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { resolveMigratedDocumentId } from './document-moves';
import {
  getLocalDocuments,
  holdDocuments,
  saveLocalDocuments,
  upsertLocalDocument,
} from './local-documents';
import { isOnlyHere, isUnanswered, postNewDocument, sendNewDocument } from './new-documents';
import {
  hasActiveClientSession,
  makeSlug,
  readClientUserCookie,
  type NewDocumentBody,
  type StoredDocumentRecord,
} from './types';
import { checkAuthor, createWorkOwner, type WorkOwner } from './work-owner';

interface NewDocument {
  docType: 'resume' | 'cover_letter';
  title: string;
  templateId?: string;
  linkedResumeId?: string | null;
  designConfig?: DesignConfig;
  content: CvContent | CoverLetterContent;
}

/**
 * Rejects when the server refuses it, when neither the server nor this browser could keep it, or
 * when the `owner` is not here any more.
 */
export async function createWorkspaceDocument(
  params: NewDocument,
  owner: WorkOwner = createWorkOwner(),
): Promise<StoredDocumentRecord> {
  await ensureSession();
  checkAuthor(owner);

  let failure: unknown;
  let linkedResumeId: string | null = null;
  try {
    if (params.linkedResumeId) linkedResumeId = await serverIdOf(params.linkedResumeId, owner);
  } catch (err) {
    failure = err;
  }
  checkAuthor(owner);
  const body: NewDocumentBody = {
    docType: params.docType,
    linkedResumeId,
    title: params.title,
    slug: makeSlug(params.title),
    templateId: params.templateId ?? 'harvard-ats-clean',
    designConfig: params.designConfig ?? {},
    content: params.content,
  };
  // One key per document: every way it is sent again reuses it.
  const create: { key: string; body?: NewDocumentBody } = { key: crypto.randomUUID() };
  const send = async () => {
    const holder = holdDocuments(owner);
    create.body = body;
    const created = await postNewDocument(create.key, body);
    return holder.isCurrent() ? upsertLocalDocument(created) : created;
  };

  // Without the CV's id the letter would lose its link, so it waits for the CV.
  if (hasActiveClientSession() && failure === undefined) {
    try {
      return await send();
    } catch (err) {
      failure = err;
    }
    if (failure instanceof ApiError && failure.status === 401 && owner.isGuest) {
      await ensureSession();
      checkAuthor(owner);
      if (hasActiveClientSession()) {
        try {
          return await send();
        } catch (err) {
          failure = err;
        }
      }
    }
    if (!isUnanswered(failure)) throw failure;
    checkAuthor(owner);
  }

  // The server is out of reach or busy: it is kept here and sent when that is over.
  const now = new Date().toISOString();
  const localDoc: StoredDocumentRecord = {
    ...body,
    id: crypto.randomUUID(),
    linkedResumeId: params.linkedResumeId ?? null,
    ownerUsername: readClientUserCookie()?.username || 'guest',
    status: 'draft',
    atsScore: null,
    designConfig: params.designConfig,
    isPublic: false,
    hasSharePassword: false,
    viewCount: 0,
    downloadCount: 0,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
    localEdit: { serverUpdatedAt: null, create },
  };
  if (saveLocalDocuments([localDoc, ...getLocalDocuments()])) return localDoc;
  // With no room for it either, it would be gone with the page.
  throw failure ?? new Error('The browser could not store the document');
}

/**
 * The id a letter can be linked to; the CV is sent first when the server does not have it. Null
 * when the server refuses the CV. Rejects when it is out of reach.
 */
async function serverIdOf(id: string, owner: WorkOwner): Promise<string | null> {
  const docId = resolveMigratedDocumentId(id);
  if (!hasActiveClientSession()) return docId;
  const resume = getLocalDocuments().find((d) => d.id === docId);
  if (!resume || !isOnlyHere(resume)) return docId;
  try {
    return (await sendNewDocument(docId, owner))?.to ?? null;
  } catch (err) {
    if (isUnanswered(err)) throw err;
    return null;
  }
}
