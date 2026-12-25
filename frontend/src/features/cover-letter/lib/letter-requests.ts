/**
 * Sends a letter to the server, as its author only. The one place that calls the repository's
 * create and update for letters.
 */

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import { ApiError } from '@/lib/api-client';
import { createWorkspaceDocument } from '@/lib/workspace/create-document';
import { saveWorkspaceDocument } from '@/lib/workspace/documents-repo';
import type { StoredDocumentRecord } from '@/lib/workspace/types';
import type { WorkOwner } from '@/lib/workspace/work-owner';

/** Browsers refuse a keepalive request with a larger body. */
const KEEPALIVE_LIMIT = 60_000;

export type SaveProblem = 'signed-out' | 'other-account' | 'discarded' | 'quota' | 'failed';

const hasStatus = (error: unknown, status: number) => error instanceof ApiError && error.status === status;

/** Why a save failed, as the person should hear it. */
export function saveProblemOf(error: unknown, owner: WorkOwner): SaveProblem {
  const access = owner.access();
  if (access !== 'open') return access;
  if (hasStatus(error, 401) && !owner.isGuest) return 'signed-out';
  return error instanceof ApiError && error.code === 'GUEST_QUOTA_EXCEEDED' ? 'quota' : 'failed';
}

/** `basedOn` gives the server version the editor holds: a save is refused when there is a newer one. */
export function createLetterRequests(owner: WorkOwner, basedOn?: () => string | undefined) {
  /** Without this the repository would send the letter as whoever is here now. */
  const checkAuthor = () => {
    if (owner.access() !== 'open') throw new Error('The author of this letter is not signed in.');
  };

  return {
    async create(letter: CoverLetterDetail): Promise<StoredDocumentRecord> {
      const send = (linkedResumeId?: string | null) => {
        checkAuthor();
        return createWorkspaceDocument({
          docType: 'cover_letter',
          title: letter.title,
          templateId: letter.templateId,
          linkedResumeId,
          designConfig: letter.designConfig,
          content: letter.content,
        });
      };
      try {
        return await send(letter.linkedResumeId);
      } catch (error) {
        // The CV was deleted: the letter matters more than the link to it.
        if (letter.linkedResumeId && hasStatus(error, 404)) return send();
        throw error;
      }
    },

    /** `null` when neither the server nor this browser stored it. */
    async update(
      id: string,
      letter: CoverLetterDetail,
      { keepalive }: { keepalive: boolean },
    ): Promise<StoredDocumentRecord | null> {
      const patch = {
        // The server refuses the whole patch when the title is blank.
        ...(letter.title.trim() ? { title: letter.title } : null),
        designConfig: letter.designConfig,
        content: letter.content,
        // Without a known version nothing is overwritten unseen either.
        expectedUpdatedAt: basedOn?.() ?? null,
      };
      const fits = () => new TextEncoder().encode(JSON.stringify(patch)).length <= KEEPALIVE_LIMIT;
      const send = async (isLast: boolean) => {
        checkAuthor();
        const { document, stored } = await saveWorkspaceDocument(id, patch, { keepalive: isLast && fits() });
        return stored ? document : null;
      };
      try {
        return await send(keepalive);
      } catch (error) {
        // A guest has nothing to sign in to: the repository starts a new guest session and moves
        // the browser's documents to it.
        if (owner.isGuest && hasStatus(error, 401)) return send(false);
        throw error;
      }
    },

    /** Deleted elsewhere. For anybody but the author a 404 only means "not yours". */
    isGone: (error: unknown) => hasStatus(error, 404) && owner.access() === 'open',

    /** The server has a newer version than the one this letter is based on. */
    isConflict: (error: unknown) => hasStatus(error, 409) && owner.access() === 'open',
  };
}
