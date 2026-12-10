'use client';

/**
 * @file extract-file.ts
 * @description Client-side CV file dispatcher supporting lossless EzCV PDFs (`forme-data.json`),
 * geometry-aware external PDFs (`pdfjs-dist`), DOCX, JSON, Markdown, and TXT.
 */

import { extractDocxText } from './extract-docx.ts';
import { extractEmbeddedEzcvData } from './extract-embedded.ts';
import { CvImportError, type ImportedCvDraft } from './normalize-cv.ts';
import { parseJsonResume } from './parse-json.ts';
import { parseResumeText } from './parse-text.ts';
import { reconstructPdfPageLines, type PositionedPdfSpan } from './pdf-layout.ts';

const MAX_IMPORT_BYTES = 10 * 1024 * 1024; // 10 MB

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

export async function extractPdfDocument(buffer: ArrayBuffer): Promise<{
  text: string;
  links: string[];
}> {
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const pdfDoc = await loadingTask.promise;

  try {
    const pages: string[] = [];
    const links: string[] = [];

    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      try {
        const viewport = page.getViewport({ scale: 1 });
        const [textContent, annotations] = await Promise.all([
          page.getTextContent(),
          page.getAnnotations().catch(() => [] as Array<{ url?: string }>),
        ]);

        for (const ann of annotations) {
          if (ann && typeof ann === 'object' && 'url' in ann && typeof ann.url === 'string') {
            links.push(ann.url);
          }
        }

        const spans: PositionedPdfSpan[] = [];
        for (const item of textContent.items) {
          if (!('str' in item) || !item.str) continue;
          const transform = Array.isArray(item.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
          spans.push({
            x: Number(transform[4]) || 0,
            y: Number(transform[5]) || 0,
            width: Number(item.width) || 0,
            height: Number(item.height) || Math.abs(Number(transform[3])) || 10,
            text: item.str,
          });
        }

        const pageLines = reconstructPdfPageLines(spans, viewport.width, viewport.height);
        if (pageLines.length > 0) {
          pages.push(pageLines.join('\n'));
        }
      } finally {
        page.cleanup();
      }
    }

    const joined = pages.join('\n\n').trim();
    if (joined.replace(/\s+/g, '').length < 20) {
      throw new CvImportError(
        'PDF_EMPTY_TEXT',
        'No selectable text found in PDF (it may be a scanned image).'
      );
    }
    return { text: joined, links: [...new Set(links)] };
  } finally {
    void pdfDoc.destroy();
  }
}

export async function extractPdfText(buffer: ArrayBuffer): Promise<string> {
  const { text } = await extractPdfDocument(buffer);
  return text;
}

function baseNameWithoutExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
}

export async function importCvFromFile(file: File): Promise<ImportedCvDraft> {
  if (file.size > MAX_IMPORT_BYTES) {
    throw new CvImportError('FILE_TOO_LARGE', 'File exceeds 10MB limit');
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const fallbackTitle = baseNameWithoutExtension(file.name) || 'Imported CV';

  if (ext === 'json') {
    const text = await file.text();
    return parseJsonResume(text, fallbackTitle);
  }

  if (ext === 'pdf') {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const embedded = await extractEmbeddedEzcvData(bytes);
    if (embedded && typeof embedded === 'object' && !Array.isArray(embedded)) {
      const rec = embedded as Record<string, unknown>;
      if (rec.content && typeof rec.content === 'object') {
        const draft = parseJsonResume(JSON.stringify(rec), fallbackTitle);
        return { ...draft, sourceFormat: 'ezcv-pdf' };
      }
    }

    const { text, links } = await extractPdfDocument(buf);
    return parseResumeText(text, { fallbackTitle, sourceFormat: 'pdf', links });
  }

  if (ext === 'docx') {
    const buf = await file.arrayBuffer();
    const extracted = await extractDocxText(buf);
    return parseResumeText(extracted, { fallbackTitle, sourceFormat: 'docx' });
  }

  if (ext === 'md' || ext === 'markdown') {
    const text = await file.text();
    return parseResumeText(text, { fallbackTitle, sourceFormat: 'markdown' });
  }

  if (ext === 'txt') {
    const text = await file.text();
    return parseResumeText(text, { fallbackTitle, sourceFormat: 'text' });
  }

  throw new CvImportError('UNSUPPORTED_FORMAT', `Unsupported file extension: .${ext}`);
}
