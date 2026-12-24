'use client';

import { useCallback, useEffect, useState } from 'react';

import { apiClient } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { resolveMigratedDocumentId } from '@/lib/workspace/document-moves';
import { hasActiveClientSession, hasRegisteredSession, type StoredDocumentRecord } from '@/lib/workspace-store';

import { isSignedOut } from '../lib/action-result';
import { readSharing, type SharingState } from '../lib/sharing';

async function fetchSharing(listedId: string, onRead: (doc: StoredDocumentRecord) => void): Promise<SharingState> {
  return readSharing({
    hasSession: hasActiveClientSession,
    hasAccount: hasRegisteredSession,
    fetch: async () => {
      await ensureSession();
      const id = encodeURIComponent(resolveMigratedDocumentId(listedId));
      const doc = await apiClient<StoredDocumentRecord>(`/documents/${id}`, { cache: 'no-store' });
      onRead(doc);
      return doc;
    },
  });
}

/**
 * How a document is shared, as the server last said. `check` is `checking` until it has answered
 * and `failed` when it could not be asked: the state is then unknown.
 */
export function useShareState(
  id: string,
  isBusy: boolean,
  /** Gets the document as just read, for the list to show the same. */
  onRead: (doc: StoredDocumentRecord) => void,
  onSignedOut: () => void,
) {
  const [sharing, setSharing] = useState<SharingState | null>(null);
  const [check, setCheck] = useState<'checking' | 'failed' | 'done'>('checking');

  useEffect(() => {
    // A change on its way would make the answer old at once.
    if (check !== 'checking' || isBusy) return;
    let isCurrent = true;
    fetchSharing(id, onRead).then(
      (next) => {
        if (!isCurrent) return;
        setSharing(next);
        setCheck('done');
      },
      (error: unknown) => {
        if (!isCurrent) return;
        if (isSignedOut(error)) onSignedOut();
        setCheck('failed');
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [id, isBusy, check, onRead, onSignedOut]);

  /** Takes what the server answered to a change. */
  const confirm = useCallback((doc: StoredDocumentRecord) => {
    setSharing({ isPublic: doc.isPublic, hasSharePassword: Boolean(doc.hasSharePassword), slug: doc.slug });
    setCheck('done');
  }, []);

  const recheck = useCallback(() => setCheck('checking'), []);

  return { sharing, check, confirm, recheck };
}
