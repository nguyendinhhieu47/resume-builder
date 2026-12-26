'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import type { CvDetail } from '@/contracts/cv.contract';
import type { PageMap } from '@/lib/pdf-engine/page-map';
import type { ResumePdfLabels } from '@/lib/pdf-engine/pdf-theme';
import {
  generateResumePdfWithPageMap,
  type ActivePdfHighlight,
} from '@/lib/pdf-engine/resume-pdf-document';

const RENDER_DELAY_MS = 140;
/** Frames drawn later than the newest one still need their map; more than this never wait. */
const KEPT_MAPS = 6;

interface CvPdfOptions {
  cv: CvDetail;
  labels: ResumePdfLabels;
  /** An empty bullet that is being edited keeps its line on the page. */
  activeHighlight: ActivePdfHighlight | null;
  /** In the builder: an empty CV says where the name goes. */
  showsPlaceholders: boolean;
  /** The page on screen is now the one this map describes. */
  onDrawn: (map: PageMap) => void;
}

/** Makes the PDF of the CV again after every change. */
export function useCvPdf({ cv, labels, activeHighlight, showsPlaceholders, onDrawn }: CvPdfOptions) {
  const [frame, setFrame] = useState<{ id: number; blob: Blob } | null>(null);
  const [isRendering, setRendering] = useState(false);
  const [failures, setFailures] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const maps = useRef(new Map<number, PageMap>());
  const lastId = useRef(0);

  useEffect(() => {
    const change = new AbortController();
    const { signal } = change;
    const timer = window.setTimeout(() => {
      setRendering(true);
      generateResumePdfWithPageMap(cv, labels, { activeHighlight, showsPlaceholders, signal })
        .then(
          ({ blob, pageMap }) => {
            if (signal.aborted) return;
            const id = ++lastId.current;
            maps.current.set(id, pageMap);
            maps.current.delete(id - KEPT_MAPS);
            setFrame({ id, blob });
            setFailures(0);
          },
          (error) => {
            if (signal.aborted) return;
            console.error('[useCvPdf] The PDF could not be made:', error);
            setFailures((count) => count + 1);
          }
        )
        .finally(() => {
          if (!signal.aborted) setRendering(false);
        });
    }, RENDER_DELAY_MS);
    return () => {
      change.abort();
      window.clearTimeout(timer);
    };
  }, [cv, labels, activeHighlight, showsPlaceholders, attempt]);

  const handleFrameDrawn = useCallback(
    (id: number) => {
      const map = maps.current.get(id);
      if (map) onDrawn(map);
    },
    [onDrawn]
  );
  const retry = useCallback(() => {
    // Now, not when the timer fires: the button must react to the press.
    setRendering(true);
    setAttempt((count) => count + 1);
  }, []);

  return { frame, isRendering, failures, retry, handleFrameDrawn };
}
