'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import { buildUpdatedSearchUrl } from '@/lib/url-state';

/** Long enough to skip the letters in between: browsers limit how often a page may change its URL. */
const WRITE_DELAY_MS = 300;

/**
 * Search text that lives in the URL, so a filtered page can be shared. Typing shows at once and
 * reaches the URL after a pause, without asking the server for anything.
 */
export function useSearchParam(key: string): [string, (text: string) => void] {
  const stored = useSearchParams().get(key) ?? '';
  /** What was typed and is not in the URL yet. */
  const [draft, setDraft] = useState<string | null>(null);
  if (draft !== null && draft === stored) setDraft(null);

  useEffect(() => {
    if (draft === null) return;
    const timer = setTimeout(() => {
      const { pathname, search, hash } = window.location;
      window.history.replaceState(null, '', buildUpdatedSearchUrl(pathname, search, hash, key, draft, ''));
    }, WRITE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft, key]);

  return [draft ?? stored, setDraft];
}
