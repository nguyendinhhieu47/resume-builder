'use client';

/**
 * @file pdf-thumbnail.ts
 * @description Renders real first-page PDF thumbnails for every CV template using the user's
 * live CV content via `@formepdf/core` WASM + `pdfjs-dist`, queued sequentially during idle
 * frames and cached in memory by `(templateId, contentHash)` — matching Reactive Resume v6.
 */

import { useEffect, useState } from 'react';
import type { CvDetail } from '@/contracts/cv.contract';
import { generateResumePdfBlob, type ResumePdfLabels } from './resume-pdf-document';

const THUMB_WIDTH = 380;

let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;
function getPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
      return pdfjs;
    });
  }
  return pdfjsPromise;
}

/** Fast FNV-1a hash over content + designConfig + labels (excluding templateId). */
function computeFingerprint(cv: CvDetail, labels?: ResumePdfLabels): string {
  const raw = JSON.stringify({
    design: cv.designConfig,
    content: cv.content,
    labels,
  });
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

const thumbnailCache = new Map<string, string>();
const inflightCache = new Map<string, Promise<string>>();
let renderQueue: Promise<unknown> = Promise.resolve();

function waitNextFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      (
        window as Window & {
          requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number;
        }
      ).requestIdleCallback(() => resolve(), { timeout: 400 });
    } else {
      setTimeout(resolve, 16);
    }
  });
}

function enqueueRender<T>(fn: () => Promise<T>): Promise<T> {
  const next = renderQueue.then(waitNextFrame).then(fn);
  renderQueue = next.catch(() => undefined);
  return next;
}

async function renderFirstPageDataUrl(
  cv: CvDetail,
  templateId: string,
  labels?: ResumePdfLabels
): Promise<string> {
  const hash = computeFingerprint(cv, labels);
  const cacheKey = `${templateId}:${hash}`;

  const hit = thumbnailCache.get(cacheKey);
  if (hit) return hit;

  const existing = inflightCache.get(cacheKey);
  if (existing) return existing;

  const job = enqueueRender(async () => {
    const blob = await generateResumePdfBlob({ ...cv, templateId }, labels);
    const [pdfjs, arrayBuf] = await Promise.all([getPdfJs(), blob.arrayBuffer()]);
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuf) });
    const pdfDoc = await loadingTask.promise;

    try {
      const page = await pdfDoc.getPage(1);
      const baseVp = page.getViewport({ scale: 1 });
      const scale = THUMB_WIDTH / baseVp.width;
      const vp = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(vp.width);
      canvas.height = Math.ceil(vp.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Thumbnail 2D context unavailable');

      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      page.cleanup();

      const dataUrl = canvas.toDataURL('image/png');
      if (thumbnailCache.size > 96) {
        const oldestKey = thumbnailCache.keys().next().value;
        if (oldestKey) thumbnailCache.delete(oldestKey);
      }
      thumbnailCache.set(cacheKey, dataUrl);
      return dataUrl;
    } finally {
      void pdfDoc.destroy();
    }
  }).finally(() => {
    inflightCache.delete(cacheKey);
  });

  inflightCache.set(cacheKey, job);
  return job;
}

export function useLiveTemplateThumbnail(
  cv: CvDetail,
  templateId: string,
  labels?: ResumePdfLabels,
  enabled: boolean = true
): { dataUrl: string | null; loading: boolean } {
  const hash = computeFingerprint(cv, labels);
  const cacheKey = `${templateId}:${hash}`;
  const [dataUrl, setDataUrl] = useState<string | null>(() => thumbnailCache.get(cacheKey) ?? null);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const cached = thumbnailCache.get(cacheKey);
    if (cached) {
      const raf = requestAnimationFrame(() => {
        if (!cancelled) {
          setDataUrl(cached);
          setLoading(false);
        }
      });
      return () => {
        cancelled = true;
        cancelAnimationFrame(raf);
      };
    }

    const timer = window.setTimeout(() => {
      setLoading(true);
      renderFirstPageDataUrl(cv, templateId, labels)
        .then((url) => {
          if (!cancelled) {
            setDataUrl(url);
            setLoading(false);
          }
        })
        .catch(() => {
          if (!cancelled) setLoading(false);
        });
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cacheKey, cv, templateId, labels, enabled]);

  return { dataUrl, loading };
}
