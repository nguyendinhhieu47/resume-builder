'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { ApiError, CLIENT_API_BASE_URL } from '@/lib/api-client';
import { getLocalDocuments, readClientUserCookie, type StoredDocumentRecord } from '@/lib/workspace-store';

import { createMoveMemory, movedLink } from '../lib/moved-link';
import { passwordHeader } from '../lib/password-header';
import { afterLoad, type LoadOutcome, type PublicViewerState } from '../lib/viewer-state';

const TIMEOUT_MS = 10_000;

const moves = createMoveMemory(() => window.sessionStorage);

/** Not `apiClient`: it drops the body of an error, and the password gate needs the title in it. */
async function fetchPublicDocument(
  username: string,
  slug: string,
  password?: string
): Promise<StoredDocumentRecord> {
  const res = await fetch(
    `${CLIENT_API_BASE_URL}/public/${encodeURIComponent(username)}/${encodeURIComponent(slug)}`,
    {
      headers: password ? { 'X-Share-Password': passwordHeader(password) } : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }
  );
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.code ?? 'UNKNOWN_ERROR', res.statusText, body);
  }
  return res.json();
}

export function usePublicCv(username: string, slug: string) {
  const [state, setState] = useState<PublicViewerState>({ status: 'loading' });
  const [isBusy, setBusy] = useState(false);
  const busy = useRef(false);
  const router = useRouter();

  /**
   * Goes where a renamed owner's link points now, once. A full page load, which search engines read
   * as a redirect; without storage to remember that across it, the router moves instead.
   */
  const follow = useCallback(
    (error: unknown): boolean => {
      const here = window.location;
      const target = movedLink(error, here);
      if (!target || moves.hasArrivedAt(here.pathname)) return false;
      if (moves.remember(new URL(target, here.origin).pathname)) here.replace(target);
      else router.replace(target);
      return true;
    },
    [router]
  );

  /** Keeps the current screen while it runs, so a retry or an unlock does not lose its place. */
  const load = useCallback(
    async (password?: string) => {
      if (busy.current) return;
      busy.current = true;
      setBusy(true);
      let outcome: LoadOutcome;
      try {
        outcome = { doc: await fetchPublicDocument(username, slug, password) };
      } catch (error) {
        // Before anything else is tried: the screen stays as it is while the page moves.
        if (follow(error)) return;
        outcome = { error };
      }
      moves.settle(window.location.pathname);
      const request = {
        username,
        slug,
        withPassword: Boolean(password),
        localDocs: getLocalDocuments(),
        signedInAs: readClientUserCookie()?.username,
      };
      setState((prev) => afterLoad(prev, outcome, request));
      busy.current = false;
      setBusy(false);
    },
    [username, slug, follow]
  );

  useEffect(() => {
    const id = window.requestAnimationFrame(() => void load());
    return () => window.cancelAnimationFrame(id);
  }, [load]);

  return { state, isBusy, load };
}
