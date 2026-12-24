'use client';

import { useEffect, useState } from 'react';

import { apiClient } from '@/lib/api-client';
import type { StoredDocumentSummary } from '@/lib/workspace-store';

import { countLosses, type Losses } from '../lib/deletion';

/**
 * A list as the server has it, or null. Not through the repositories, which answer with this
 * browser's copy when the server does not.
 */
async function fetchItems<T>(path: string): Promise<T[] | null> {
  try {
    const { items } = await apiClient<{ items?: T[] }>(path, { cache: 'no-store' });
    return Array.isArray(items) ? items : null;
  } catch {
    return null;
  }
}

/** What deleting the account would take, read from the server now. No numbers until it is known. */
export function useLosses(): Losses {
  const [losses, setLosses] = useState(() => countLosses([null], null));

  useEffect(() => {
    let isCurrent = true;
    void Promise.all([
      fetchItems<StoredDocumentSummary>('/documents?view=summary'),
      fetchItems<StoredDocumentSummary>('/documents?view=summary&trash=true'),
      fetchItems('/applications'),
    ]).then(([active, trashed, applications]) => {
      if (isCurrent) setLosses(countLosses([active, trashed], applications));
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  return losses;
}
