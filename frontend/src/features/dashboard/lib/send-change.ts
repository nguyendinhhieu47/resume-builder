import { apiClient } from '@/lib/api-client';
import { DocumentAnswer } from '@/lib/workspace/answers';
import {
  duplicateWorkspaceDocument,
  renameWorkspaceDocument,
  restoreWorkspaceDocument,
  serverDocumentId,
  softDeleteWorkspaceDocument,
  type StoredAction,
} from '@/lib/workspace/document-actions';
import { hasActiveClientSession, type StoredDocumentRecord } from '@/lib/workspace/types';
import { checkAuthor, createWorkOwner, type WorkOwner } from '@/lib/workspace/work-owner';

import type { StoredChange } from './action-result';
import { mirrorServerDocument } from './server-document';
import { sendSharing } from './sharing';

/** A document as the server has it, for the `owner` of the list it is in. */
export async function readServerDocument(listedId: string, owner: WorkOwner): Promise<StoredDocumentRecord> {
  const id = encodeURIComponent(await serverDocumentId(listedId, owner));
  const doc = await apiClient(`/documents/${id}`, { schema: DocumentAnswer, cache: 'no-store' });
  checkAuthor(owner);
  return doc;
}

/**
 * Asks the repository for a change by the `owner` of the list. Resolves when it is stored, with
 * what is now where if that can be this device only, and rejects when it is not.
 */
export async function sendChange(id: string, change: StoredChange, owner: WorkOwner = createWorkOwner()): Promise<StoredAction | void> {
  switch (change.type) {
    case 'trash':
      return softDeleteWorkspaceDocument(id, owner);
    case 'restore':
      return restoreWorkspaceDocument(id, owner);
    case 'duplicate': {
      const copy = await duplicateWorkspaceDocument(id, owner);
      return { id: copy.id, isSent: !copy.localEdit };
    }
    case 'rename':
      return renameWorkspaceDocument(id, change.title, owner);
    case 'share': {
      const serverId = encodeURIComponent(await serverDocumentId(id, owner));
      // Not through the repository, which keeps a change to itself when the server does not answer.
      await sendSharing(change, {
        hasSession: hasActiveClientSession,
        patch: (body) => apiClient(`/documents/${serverId}`, { schema: DocumentAnswer, method: 'PATCH', body }),
        mirror: (doc) => {
          if (owner.access() === 'open') mirrorServerDocument(doc);
        },
      });
    }
  }
}
