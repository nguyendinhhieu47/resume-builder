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

let engineCheck: Promise<void> | null = null;

/**
 * The PDF engine remembers for ever that its WASM file did not load, and trying again would never
 * help. So it only gets to load it when the file can be reached.
 */
function reachEngine(): Promise<void> {
  engineCheck ??= fetch('/forme_bg.wasm', { method: 'HEAD' })
    .then((response) => {
      if (!response.ok) throw new Error(`The PDF engine cannot be reached (${response.status})`);
    })
    .catch((error) => {
      engineCheck = null;
      throw error;
    });
  return engineCheck;
}

interface CvPdfOptions {
  cv: CvDetail;
  labels: ResumePdfLabels;
  /** An empty bullet that is being edited keeps its line on the page. */
  activeHighlight: ActivePdfHighlight | null;
  /** The page on screen is now the one this map describes. */
  onDrawn: (map: PageMap) => void;
}

/** Makes the PDF of the CV again after every change. */
export function useCvPdf({ cv, labels, activeHighlight, onDrawn }: CvPdfOptions) {
  const [frame, setFrame] = useState<{ id: number; blob: Blob } | null>(null);
  const [isRendering, setRendering] = useState(false);
  const [failures, setFailures] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const maps = useRef(new Map<number, PageMap>());
  const lastId = useRef(0);

  useEffect(() => {
    // Ahead of the first PDF, which asks again if this fails.
    reachEngine().catch(() => {});
  }, []);

  useEffect(() => {
    let isCancelled = false;
    const timer = window.setTimeout(() => {
      setRendering(true);
      reachEngine()
        .then(() => generateResumePdfWithPageMap(cv, labels, { activeHighlight }))
        .then(
          ({ blob, pageMap }) => {
            if (isCancelled) return;
            const id = ++lastId.current;
            maps.current.set(id, pageMap);
            maps.current.delete(id - KEPT_MAPS);
            setFrame({ id, blob });
            setFailures(0);
          },
          (error) => {
            console.error('[useCvPdf] The PDF could not be made:', error);
            if (!isCancelled) setFailures((count) => count + 1);
          }
        )
        .finally(() => {
          if (!isCancelled) setRendering(false);
        });
    }, RENDER_DELAY_MS);
    return () => {
      isCancelled = true;
      window.clearTimeout(timer);
    };
  }, [cv, labels, activeHighlight, attempt]);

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
