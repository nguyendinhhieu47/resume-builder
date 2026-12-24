'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import type { CvDetail } from '@/contracts/cv.contract';
import { SAMPLE_CV_DATA } from '@/features/cv-workbench';
import { ApiError, CLIENT_API_BASE_URL } from '@/lib/api-client';
import { getLocalDocuments, toCvDetail, type StoredDocumentRecord } from '@/lib/workspace-store';

import { gateErrorKey, loadFailureKind, localCopyFor, lockedTitle } from '../lib/load-failure';

const TIMEOUT_MS = 10_000;

export type PublicCvState =
  | { status: 'loading' }
  | { status: 'ready'; cv: CvDetail; unlocked: boolean }
  | { status: 'locked'; title: string; error?: ReturnType<typeof gateErrorKey> }
  | { status: 'not-found' }
  | { status: 'network' };

/** Not `apiClient`: it drops the body of an error, and the password gate needs the title in it. */
async function fetchPublicDocument(
  username: string,
  slug: string,
  password?: string
): Promise<StoredDocumentRecord> {
  const res = await fetch(
    `${CLIENT_API_BASE_URL}/public/${encodeURIComponent(username)}/${encodeURIComponent(slug)}`,
    {
      headers: password ? { 'X-Share-Password': password } : undefined,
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
  const [state, setState] = useState<PublicCvState>({ status: 'loading' });
  const [isBusy, setBusy] = useState(false);
  const busy = useRef(false);

  /** Keeps the current screen while it runs, so a retry or an unlock does not lose its place. */
  const load = useCallback(
    async (password?: string) => {
      if (busy.current) return;
      busy.current = true;
      setBusy(true);
      const show = (doc: StoredDocumentRecord) =>
        setState({ status: 'ready', cv: toCvDetail(doc, SAMPLE_CV_DATA), unlocked: Boolean(password) });
      try {
        show(await fetchPublicDocument(username, slug, password));
      } catch (err) {
        const kind = loadFailureKind(err);
        const local = kind === 'password' ? undefined : localCopyFor(getLocalDocuments(), slug);
        if (local) show(local);
        else if (password && kind !== 'not-found') {
          setState((prev) => ({
            status: 'locked',
            title: prev.status === 'locked' ? prev.title : lockedTitle(err, slug),
            error: gateErrorKey(err),
          }));
        } else if (kind === 'password') {
          setState({ status: 'locked', title: lockedTitle(err, slug) });
        } else setState({ status: kind });
      } finally {
        busy.current = false;
        setBusy(false);
      }
    },
    [username, slug]
  );

  useEffect(() => {
    const id = window.requestAnimationFrame(() => void load());
    return () => window.cancelAnimationFrame(id);
  }, [load]);

  return { state, isBusy, load };
}
