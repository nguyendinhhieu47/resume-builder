'use client';

import { useEffect, useState } from 'react';

import { apiClient } from '@/lib/api-client';
import { loadJobApplications, type StoredDocumentSummary } from '@/lib/workspace-store';

import { countLosses, type Losses } from '../lib/deletion';

/** Not through the repository, which answers with this browser's copy when the server does not. */
async function fetchSummaries(query: string): Promise<StoredDocumentSummary[] | null> {
  const data = await apiClient<{ items?: StoredDocumentSummary[] }>(`/documents?view=summary${query}`, {
    cache: 'no-store',
  });
  return Array.isArray(data.items) ? data.items : null;
}

async function fetchApplications(): Promise<unknown[] | null> {
  const { items, error } = await loadJobApplications();
  return error ? null : items;
}

const orNull = <T>(request: Promise<T | null>) => request.catch(() => null);

/** What deleting the account would take, read from the server now. No numbers until it is known. */
export function useLosses(): Losses {
  const [losses, setLosses] = useState(() => countLosses([null], null));

  useEffect(() => {
    let isCurrent = true;
    void Promise.all([
      orNull(fetchSummaries('')),
      orNull(fetchSummaries('&trash=true')),
      orNull(fetchApplications()),
    ]).then(([active, trashed, applications]) => {
      if (isCurrent) setLosses(countLosses([active, trashed], applications));
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  return losses;
}
