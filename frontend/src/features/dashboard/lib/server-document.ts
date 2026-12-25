import { getLocalDocuments, refreshLocalDocument } from '@/lib/workspace/local-documents';
import type { StoredDocumentRecord } from '@/lib/workspace/types';

/**
 * Copies a document the server answered with to the local mirror, which can hold an edit the
 * server does not have: that one stays. Returns the local record, for the list to show.
 */
export function mirrorServerDocument(doc: StoredDocumentRecord): StoredDocumentRecord {
  // The answer for one document does not name its owner.
  const owner = getLocalDocuments().find((item) => item.id === doc.id)?.ownerUsername;
  // Not told what was sent: a share change touches none of what an unsent edit holds, and telling
  // it would re-date the editor's draft.
  return refreshLocalDocument(owner ? { ownerUsername: owner, ...doc } : doc);
}
