'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { registerWorkspaceCleanupHook } from '@/lib/workspace-store';
import type { WorkOwner } from '@/lib/workspace/work-owner';
import { loadTargetJd, saveTargetJd } from '../lib/target-jd-store';

const WRITE_DEBOUNCE_MS = 500;

export interface UseTargetJdReturn {
  targetJd: string;
  setTargetJd: (jd: string) => void;
  /** Shows the text its owner stored for this CV. */
  openTargetJd: (docId: string, owner: WorkOwner) => void;
  /** The same CV now has this id; its stored text has been moved already. */
  renameTargetJd: (docId: string) => void;
}

/** The job description of the open CV, remembered in this browser. */
export function useTargetJd(): UseTargetJdReturn {
  const [targetJd, setText] = useState('');
  const docIdRef = useRef<string | null>(null);
  const ownerRef = useRef<WorkOwner | null>(null);
  const pendingRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const dropTimer = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const flushTargetJd = useCallback(() => {
    dropTimer();
    if (pendingRef.current === null || docIdRef.current === null) return;
    saveTargetJd(docIdRef.current, pendingRef.current, ownerRef.current?.scope());
    pendingRef.current = null;
  }, [dropTimer]);

  const setTargetJd = useCallback(
    (jd: string) => {
      setText(jd);
      pendingRef.current = jd;
      dropTimer();
      timerRef.current = window.setTimeout(flushTargetJd, WRITE_DEBOUNCE_MS);
    },
    [dropTimer, flushTargetJd]
  );

  const openTargetJd = useCallback(
    (docId: string, owner: WorkOwner) => {
      if (docIdRef.current === docId) return;
      const typedBeforeOpen = docIdRef.current === null && pendingRef.current !== null;
      if (!typedBeforeOpen) flushTargetJd();
      docIdRef.current = docId;
      ownerRef.current = owner;
      if (typedBeforeOpen) flushTargetJd();
      else setText(loadTargetJd(docId, owner.scope()));
    },
    [flushTargetJd]
  );

  const renameTargetJd = useCallback(
    (docId: string) => {
      if (docIdRef.current === null) return;
      docIdRef.current = docId;
      // Text (or its removal) still waiting is newer than the one that was moved.
      if (pendingRef.current !== null) flushTargetJd();
      else setText((shown) => shown || loadTargetJd(docId, ownerRef.current?.scope()));
    },
    [flushTargetJd]
  );

  useEffect(() => {
    window.addEventListener('pagehide', flushTargetJd);
    // Signing out clears the workspace; a late write must not bring the text back.
    const unregister = registerWorkspaceCleanupHook((whose) => {
      if (whose === 'guest' && ownerRef.current?.isGuest === false) return;
      dropTimer();
      pendingRef.current = null;
    });
    return () => {
      window.removeEventListener('pagehide', flushTargetJd);
      unregister();
      flushTargetJd();
    };
  }, [dropTimer, flushTargetJd]);

  return { targetJd, setTargetJd, openTargetJd, renameTargetJd };
}
