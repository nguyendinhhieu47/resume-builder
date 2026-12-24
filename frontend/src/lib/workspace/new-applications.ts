/**
 * @file new-applications.ts
 * @description Sends the job applications a guest made without a connection, once they have an
 * account.
 */

import type { JobApplication } from '@/contracts/job-tracker.contract';
import { ApiError, apiClient } from '@/lib/api-client';
import { resolveMigratedDocumentId } from './document-moves';
import { getLocalDocuments } from './local-documents';
import { isOnlyHere, isUnanswered, sendNewDocument } from './new-documents';

/** The id the server knows an attached document by. Rejects while the server does not have it. */
async function serverIdOf(id: string | null | undefined): Promise<string | null> {
  if (!id) return null;
  const docId = resolveMigratedDocumentId(id);
  const local = getLocalDocuments().find((doc) => doc.id === docId);
  if (!local || !isOnlyHere(local)) return docId;
  return (await sendNewDocument(docId))?.to ?? null;
}

async function send(item: JobApplication): Promise<JobApplication> {
  const { id, createdAt: _created, updatedAt: _updated, ...rest } = item;
  void _created;
  void _updated;
  const post = (key: string, links: Pick<JobApplication, 'resumeId' | 'coverLetterId'>) =>
    apiClient<JobApplication>('/applications', {
      method: 'POST',
      // Its own id, so that a lost answer does not make a second one.
      headers: { 'Idempotency-Key': key },
      body: { ...rest, ...links },
    });
  const links = { resumeId: await serverIdOf(item.resumeId), coverLetterId: await serverIdOf(item.coverLetterId) };
  try {
    return await post(id, links);
  } catch (error) {
    // An attached document is gone; the application matters more than the link.
    const hasLink = links.resumeId !== null || links.coverLetterId !== null;
    if (!hasLink || !(error instanceof ApiError) || error.status !== 404) throw error;
    return post(`${id}:unlinked`, { resumeId: null, coverLetterId: null });
  }
}

/** Returns the same list, with the server's record of each one it took. */
export async function sendNewApplications(items: JobApplication[], isWanted: () => boolean): Promise<JobApplication[]> {
  const result = [...items];
  for (const [index, item] of items.entries()) {
    if (!isWanted()) break;
    try {
      result[index] = await send(item);
    } catch (error) {
      // It stays here. The next one would fare no better without an answer or a session.
      if (isUnanswered(error) || (error as ApiError).status === 401) break;
    }
  }
  return result;
}
