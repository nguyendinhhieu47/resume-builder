'use client';

/**
 * @file pdf-thumbnail.ts
 * @description Renders real first-page PDF thumbnails for both CV templates and saved
 * workspace documents (Resumes & Cover Letters) via `@formepdf/core` WASM + `pdfjs-dist`,
 * queued sequentially during idle frames and cached in memory.
 */

import { useEffect, useState } from 'react';
import type { CoverLetterContent, CoverLetterDetail } from '@/contracts/cover-letter.contract';
import type { CvContent, CvDetail } from '@/contracts/cv.contract';
import { resolveDocumentLanguage } from '@/i18n/locales';
import { cvPdfLabels } from '@/lib/cv-pdf-labels';
import { normalizeLegacyPersonalLinks } from '@/lib/resume-presets';
import { registerWorkspaceCleanupHook } from '@/lib/workspace/storage';
import type { StoredDocumentRecord } from '@/lib/workspace/types';
import { generateCoverLetterPdfBlob } from './cover-letter-pdf-document';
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

/** Fast FNV-1a hash over serializable input. */
function fnv1aHash(payload: unknown): string {
  const raw = JSON.stringify(payload);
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

export function clearDocumentThumbnailCache(): void {
  thumbnailCache.clear();
  inflightCache.clear();
}

if (typeof window !== 'undefined') {
  registerWorkspaceCleanupHook(clearDocumentThumbnailCache);
}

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

async function renderBlobFirstPageDataUrl(
  cacheKey: string,
  produceBlob: () => Promise<Blob>
): Promise<string> {
  const hit = thumbnailCache.get(cacheKey);
  if (hit) return hit;

  const existing = inflightCache.get(cacheKey);
  if (existing) return existing;

  const job = enqueueRender(async () => {
    const blob = await produceBlob();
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

function toCoverLetterDetail(doc: StoredDocumentRecord): CoverLetterDetail {
  return {
    id: doc.id,
    docType: 'cover_letter',
    linkedResumeId: doc.linkedResumeId ?? null,
    title: doc.title,
    slug: doc.slug,
    templateId: doc.templateId,
    designConfig: doc.designConfig,
    content: doc.content as CoverLetterContent,
    isPublic: doc.isPublic,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function toCvDetail(doc: StoredDocumentRecord): CvDetail {
  return {
    id: doc.id,
    docType: doc.docType,
    ownerUsername: doc.ownerUsername,
    linkedResumeId: doc.linkedResumeId ?? null,
    title: doc.title,
    slug: doc.slug,
    templateId: doc.templateId,
    status: doc.status,
    atsScore: doc.atsScore,
    isPublic: doc.isPublic,
    hasSharePassword: doc.hasSharePassword,
    viewCount: doc.viewCount,
    downloadCount: doc.downloadCount,
    deletedAt: doc.deletedAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    designConfig: doc.designConfig,
    content: doc.content as CvContent,
  };
}

export async function generateStoredDocumentPdfBlob(
  doc: StoredDocumentRecord,
  uiLocale: string
): Promise<Blob> {
  if (doc.docType === 'cover_letter') {
    return generateCoverLetterPdfBlob(toCoverLetterDetail(doc));
  }
  // As the builder opens it: with the old LinkedIn and GitHub fields among the profiles.
  return generateResumePdfBlob(normalizeLegacyPersonalLinks(toCvDetail(doc)), cvPdfLabels(doc, uiLocale));
}

export async function downloadStoredDocumentPdf(
  doc: StoredDocumentRecord,
  uiLocale: string
): Promise<void> {
  const blob = await generateStoredDocumentPdfBlob(doc, uiLocale);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${doc.slug || 'document'}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function useLiveTemplateThumbnail(
  cv: CvDetail,
  templateId: string,
  labels?: ResumePdfLabels,
  enabled: boolean = true
): { dataUrl: string | null; loading: boolean } {
  const hash = fnv1aHash({ design: cv.designConfig, content: cv.content, labels });
  const cacheKey = `${templateId}:${hash}`;
  const [rendered, setRendered] = useState<{ key: string; url: string } | null>(() => {
    const hit = thumbnailCache.get(cacheKey);
    return hit ? { key: cacheKey, url: hit } : null;
  });
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const cached = thumbnailCache.get(cacheKey);
    if (cached) {
      const raf = requestAnimationFrame(() => {
        if (!cancelled) {
          setRendered({ key: cacheKey, url: cached });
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
      renderBlobFirstPageDataUrl(cacheKey, () =>
        generateResumePdfBlob({ ...cv, templateId }, labels)
      )
        .then((url) => {
          if (!cancelled) {
            setRendered({ key: cacheKey, url });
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

  const dataUrl =
    thumbnailCache.get(cacheKey) ?? (rendered?.key === cacheKey ? rendered.url : null);
  return { dataUrl, loading };
}

export function useDocumentThumbnail(
  doc: StoredDocumentRecord,
  uiLocale: string,
  enabled: boolean = true
): { dataUrl: string | null; loading: boolean } {
  const docLang = resolveDocumentLanguage(doc.designConfig?.documentLanguage, uiLocale);
  const hash = fnv1aHash({
    design: doc.designConfig,
    content: doc.content,
    docLang,
  });
  const cacheKey = `${doc.docType}:${doc.templateId}:${hash}`;
  const [rendered, setRendered] = useState<{ key: string; url: string } | null>(() => {
    const hit = thumbnailCache.get(cacheKey);
    return hit ? { key: cacheKey, url: hit } : null;
  });
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const cached = thumbnailCache.get(cacheKey);
    if (cached) {
      const raf = requestAnimationFrame(() => {
        if (!cancelled) {
          setRendered({ key: cacheKey, url: cached });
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
      renderBlobFirstPageDataUrl(cacheKey, () => generateStoredDocumentPdfBlob(doc, uiLocale))
        .then((url) => {
          if (!cancelled) {
            setRendered({ key: cacheKey, url });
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
  }, [cacheKey, doc, uiLocale, enabled]);

  const dataUrl =
    thumbnailCache.get(cacheKey) ?? (rendered?.key === cacheKey ? rendered.url : null);
  return { dataUrl, loading };
}
