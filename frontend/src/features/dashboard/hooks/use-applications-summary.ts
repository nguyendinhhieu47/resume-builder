'use client';

import { useEffect, useState } from 'react';

import {
  fetchJobApplications,
  hasActiveClientSession,
  readScopedRaw,
  WORKSPACE_KEYS,
} from '@/lib/workspace-store';

import { summarizeApplications, type ApplicationsSummary } from '../lib/applications-summary';

/** `null` while loading and when there are no applications. */
export function useApplicationsSummary(): ApplicationsSummary | null {
  const [summary, setSummary] = useState<ApplicationsSummary | null>(null);

  useEffect(() => {
    // Reading an empty job tracker without a session fills it with examples; only its own page should.
    if (!hasActiveClientSession() && readScopedRaw(WORKSPACE_KEYS.applications) === null) return;
    let isCurrent = true;
    fetchJobApplications().then(
      (items) => {
        if (isCurrent) setSummary(summarizeApplications(items));
      },
      // The card is extra; without the numbers it stays away.
      () => {},
    );
    return () => {
      isCurrent = false;
    };
  }, []);

  return summary;
}
