'use client';

import { useCallback, useRef, type RefObject } from 'react';
import type { CvDetail } from '@/contracts/cv.contract';
import type { WriteLog } from '../lib/document-sync';
import { hasPlaceForDrafts, writeDraft } from '../lib/draft-store';
import type { SaveSession } from '../lib/save-session';
import { selectUnloadMirror } from '../lib/unload-mirror';

const LOCAL_MIRROR_DEBOUNCE_MS = 1500;

export interface UseDraftMirrorReturn {
  /** Writes the draft now; returns whether the browser kept it. */
  writeMirror: (cv: CvDetail) => boolean;
  scheduleMirror: (cv: CvDetail) => void;
  /** Unload path: an edit made within the autosave debounce is only on screen, so write it too. */
  flushMirrorForUnload: () => void;
  /** Forgets what is waiting to be written (the workspace was cleared). */
  dropMirror: () => void;
}

/** The draft of the open CV in this browser: what a crash or a closed tab leaves behind. */
export function useDraftMirror(
  sessionRef: RefObject<SaveSession>,
  writeLog: WriteLog,
  /** Another CV's edit gave way to this one and is on the page only. */
  onStranded: () => void
): UseDraftMirrorReturn {
  const timerRef = useRef<number | null>(null);
  const pendingRef = useRef<CvDetail | null>(null);

  const writeMirror = useCallback(
    (cv: CvDetail): boolean => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = null;
      pendingRef.current = null;
      const session = sessionRef.current;
      return session.mounted && writeDraft(session, writeLog, cv);
    },
    [sessionRef, writeLog]
  );

  const flushMirror = useCallback(() => {
    if (!pendingRef.current || writeMirror(pendingRef.current)) return;
    const { mounted, owner } = sessionRef.current;
    if (mounted && !hasPlaceForDrafts(owner.scope())) onStranded();
  }, [onStranded, sessionRef, writeMirror]);

  const flushMirrorForUnload = useCallback(() => {
    const { dirty, cv } = sessionRef.current;
    pendingRef.current = selectUnloadMirror(dirty, pendingRef.current, cv);
    flushMirror();
  }, [flushMirror, sessionRef]);

  const scheduleMirror = useCallback(
    (cv: CvDetail) => {
      if (!sessionRef.current.mounted) return;
      pendingRef.current = cv;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(flushMirror, LOCAL_MIRROR_DEBOUNCE_MS);
    },
    [flushMirror, sessionRef]
  );

  const dropMirror = useCallback(() => {
    pendingRef.current = null;
  }, []);

  return { writeMirror, scheduleMirror, flushMirrorForUnload, dropMirror };
}
