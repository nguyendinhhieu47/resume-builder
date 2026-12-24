import { apiClient } from '@/lib/api-client';
import {
  duplicateWorkspaceDocument,
  renameWorkspaceDocument,
  restoreWorkspaceDocument,
  serverDocumentId,
  softDeleteWorkspaceDocument,
} from '@/lib/workspace/document-actions';
import { hasActiveClientSession, type StoredDocumentRecord } from '@/lib/workspace/types';

import type { StoredChange } from './action-result';
import { mirrorServerDocument } from './server-document';
import { sendSharing } from './sharing';

/** Asks the repository for a change. Resolves when it is stored and rejects when it is not. */
export async function sendChange(id: string, change: StoredChange): Promise<void> {
  switch (change.type) {
    case 'trash':
      return softDeleteWorkspaceDocument(id);
    case 'restore':
      return void (await restoreWorkspaceDocument(id));
    case 'duplicate':
      return void (await duplicateWorkspaceDocument(id));
    case 'rename':
      return renameWorkspaceDocument(id, change.title);
    case 'share': {
      const serverId = encodeURIComponent(await serverDocumentId(id));
      // Not through the repository, which keeps a change to itself when the server does not answer.
      await sendSharing(change, {
        hasSession: hasActiveClientSession,
        patch: (body) => apiClient<StoredDocumentRecord>(`/documents/${serverId}`, { method: 'PATCH', body }),
        mirror: mirrorServerDocument,
      });
    }
  }
}
