'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { CvDetail } from '@/contracts/cv.contract';
import type { CvSaver } from '../lib/cv-saver';

interface UseScoreSaveInput {
  saverRef: RefObject<CvSaver | null>;
  cv: CvDetail;
  dirty: boolean;
  hydrated: boolean;
  /** The CV the score was computed from. */
  atsScoredCv: CvDetail;
}

/**
 * The documents page shows the stored score, and a CV that nobody edits would never get one.
 * Call the returned function with the stored score when a CV was opened.
 */
export function useScoreSave({ saverRef, cv, dirty, hydrated, atsScoredCv }: UseScoreSaveInput) {
  const [opened, setOpened] = useState<{ score: number | null } | null>(null);
  const checked = useRef<typeof opened>(null);
  // An unsaved CV is saved with its score.
  const isScored = hydrated && !dirty && atsScoredCv === cv;

  useEffect(() => {
    if (!isScored || !opened || checked.current === opened) return;
    const timer = window.setTimeout(() => {
      checked.current = opened;
      void saverRef.current?.saveScore(opened.score);
    });
    return () => window.clearTimeout(timer);
  }, [isScored, opened, saverRef]);

  return useCallback((score: number | null) => setOpened({ score }), []);
}
