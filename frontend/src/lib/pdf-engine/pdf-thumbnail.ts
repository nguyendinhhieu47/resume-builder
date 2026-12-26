'use client';

/**
 * @file pdf-thumbnail.ts
 * @description Renders real first-page PDF thumbnails for saved workspace documents
 * (Resumes & Cover Letters) via `@formepdf/core` WASM + `pdfjs-dist`,
 * queued sequentially during idle frames and cached in memory.
 */

import { useEffect, useMemo, useState } from 'react';
import type { CoverLetterContent, CoverLetterDetail } from '@/contracts/cover-letter.contract';
import type { CvContent, CvDetail } from '@/contracts/cv.contract';
import { resolveDocumentLanguage } from '@/i18n/locales';
import { cvPdfLabels } from '@/lib/cv-pdf-labels';
import { downloadFile } from '@/lib/download-file';
import { loadPdfJs } from '@/lib/load-pdfjs';
import { normalizeLegacyPersonalLinks } from '@/lib/resume-presets';
import { registerWorkspaceCleanupHook } from '@/lib/workspace/storage';
import type { StoredDocumentRecord } from '@/lib/workspace/types';
import { generateCoverLetterPdfBlob } from './cover-letter-pdf-document';
import { generateResumePdfBlob } from './resume-pdf-document';

const THUMB_WIDTH = 380;
const MAX_THUMBNAILS = 96;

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
  for (const url of thumbnailCache.values()) URL.revokeObjectURL(url);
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

async function renderFirstPage(
  cacheKey: string,
  produceBlob: () => Promise<Blob>
): Promise<string> {
  const hit = thumbnailCache.get(cacheKey);
  if (hit) return hit;

  const existing = inflightCache.get(cacheKey);
  if (existing) return existing;

  const job: Promise<string> = enqueueRender(async () => {
    const blob = await produceBlob();
    const [pdfjs, arrayBuf] = await Promise.all([loadPdfJs(), blob.arrayBuffer()]);
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuf) });
    const pdfDoc = await loadingTask.promise;

    try {
      const page = await pdfDoc.getPage(1);
      const baseVp = page.getViewport({ scale: 1 });
      const scale = THUMB_WIDTH / baseVp.width;
      const vp = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      // Rounded down: a last row the page only half covers would be a white line on dark paper.
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Thumbnail 2D context unavailable');

      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      page.cleanup();

      const image = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!image) throw new Error('The thumbnail could not be encoded');
      if (inflightCache.get(cacheKey) !== job) throw new Error('The cache was cleared meanwhile');
      const url = URL.createObjectURL(image);
      if (thumbnailCache.size > MAX_THUMBNAILS) {
        const [oldestKey, oldestUrl] = thumbnailCache.entries().next().value!;
        thumbnailCache.delete(oldestKey);
        // A picture on screen stays: only a new one could not be loaded from it.
        URL.revokeObjectURL(oldestUrl);
      }
      thumbnailCache.set(cacheKey, url);
      return url;
    } finally {
      void pdfDoc.destroy();
    }
  }).finally(() => {
    if (inflightCache.get(cacheKey) === job) inflightCache.delete(cacheKey);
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
  downloadFile(blob, `${doc.slug || 'document'}.pdf`);
}

/** The address of the picture, or null until it is made. */
export function useDocumentThumbnail(
  doc: StoredDocumentRecord,
  uiLocale: string,
  enabled: boolean = true
): string | null {
  const docLang = resolveDocumentLanguage(doc.designConfig?.documentLanguage, uiLocale);
  const { docType, templateId, designConfig, content } = doc;
  const cacheKey = useMemo(
    () => `${docType}:${templateId}:${fnv1aHash({ design: designConfig, content, docLang })}`,
    [docType, templateId, designConfig, content, docLang],
  );
  const [rendered, setRendered] = useState<{ key: string; url: string } | null>(() => {
    const hit = thumbnailCache.get(cacheKey);
    return hit ? { key: cacheKey, url: hit } : null;
  });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const cached = thumbnailCache.get(cacheKey);
    if (cached) {
      const raf = requestAnimationFrame(() => {
        if (!cancelled) {
          setRendered({ key: cacheKey, url: cached });
        }
      });
      return () => {
        cancelled = true;
        cancelAnimationFrame(raf);
      };
    }

    const timer = window.setTimeout(() => {
      renderFirstPage(cacheKey, () => generateStoredDocumentPdfBlob(doc, uiLocale))
        .then((url) => {
          if (!cancelled) setRendered({ key: cacheKey, url });
        })
        // The card shows an icon instead.
        .catch(() => {});
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cacheKey, doc, uiLocale, enabled]);

  return thumbnailCache.get(cacheKey) ?? (rendered?.key === cacheKey ? rendered.url : null);
}
