import { detectCjkFontPack, warmPdfEngine } from '@/lib/pdf-engine/forme-client';
import type { StoredDocumentRecord } from '@/lib/workspace-store';

/** Loads the PDF engine and the fonts of a document that is likely to be opened next. */
export function warmDocument(doc: StoredDocumentRecord): void {
  const language = doc.designConfig?.documentLanguage;
  const pack = detectCjkFontPack(
    JSON.stringify(doc.content),
    language && language !== 'auto' ? language : undefined,
  );
  warmPdfEngine('serif', pack);
}
