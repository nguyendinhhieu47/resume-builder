/**
 * @file forme-client.ts
 * @description PDFs in the browser with the Rust/WASM engine of `@formepdf`: which fonts a document
 * needs, and React elements in, a PDF out. The drawing is done by `render-job.ts` in a worker.
 */

import type { ReactElement } from 'react';
import type { FontRegistration } from '@formepdf/react';
import type { AppLocale } from '../../i18n/locales.ts';
import {
  collectFormeSourceAndFieldMap,
  extractPageMap,
  type FormeSourceLocation,
  type PageMap,
} from './page-map.ts';
import { drawPdf, warmPdfWorker } from './pdf-worker-client.ts';

export type PdfFontCategory = 'serif' | 'sans' | 'mono';
export type CjkFontPackId = 'cjk-sc' | 'cjk-tc' | 'cjk-jp' | 'cjk-kr';

const FONT_FILE_MAP: Record<
  PdfFontCategory,
  { family: string; files: { src: string; fontWeight: 'normal' | 'bold'; fontStyle: 'normal' | 'italic' }[] }
> = {
  serif: {
    family: 'EzcvSerif',
    files: [
      { src: '/fonts/LiberationSerif-Regular.ttf', fontWeight: 'normal', fontStyle: 'normal' },
      { src: '/fonts/LiberationSerif-Bold.ttf', fontWeight: 'bold', fontStyle: 'normal' },
      { src: '/fonts/LiberationSerif-Italic.ttf', fontWeight: 'normal', fontStyle: 'italic' },
      { src: '/fonts/LiberationSerif-BoldItalic.ttf', fontWeight: 'bold', fontStyle: 'italic' },
    ],
  },
  sans: {
    family: 'EzcvSans',
    files: [
      { src: '/fonts/LiberationSans-Regular.ttf', fontWeight: 'normal', fontStyle: 'normal' },
      { src: '/fonts/LiberationSans-Bold.ttf', fontWeight: 'bold', fontStyle: 'normal' },
      { src: '/fonts/LiberationSans-Italic.ttf', fontWeight: 'normal', fontStyle: 'italic' },
      { src: '/fonts/LiberationSans-BoldItalic.ttf', fontWeight: 'bold', fontStyle: 'italic' },
    ],
  },
  mono: {
    family: 'EzcvMono',
    files: [
      { src: '/fonts/JetBrainsMono-Regular.ttf', fontWeight: 'normal', fontStyle: 'normal' },
      { src: '/fonts/JetBrainsMono-Bold.ttf', fontWeight: 'bold', fontStyle: 'normal' },
      { src: '/fonts/JetBrainsMono-Italic.ttf', fontWeight: 'normal', fontStyle: 'italic' },
      { src: '/fonts/JetBrainsMono-BoldItalic.ttf', fontWeight: 'bold', fontStyle: 'italic' },
    ],
  },
};

export const LATIN_FONT_FILES = FONT_FILE_MAP;

export const CJK_PACK_FAMILIES: Record<CjkFontPackId, string> = {
  'cjk-sc': 'EzcvCjkSc',
  'cjk-tc': 'EzcvCjkTc',
  'cjk-jp': 'EzcvCjkJp',
  'cjk-kr': 'EzcvCjkKr',
};

const CJK_PACK_MAP: Record<
  CjkFontPackId,
  { family: string; src: string }
> = {
  'cjk-sc': {
    family: 'EzcvCjkSc',
    src: '/api/fonts/cjk-sc?v=2',
  },
  'cjk-tc': {
    family: 'EzcvCjkTc',
    src: '/api/fonts/cjk-tc?v=2',
  },
  'cjk-jp': {
    family: 'EzcvCjkJp',
    src: '/api/fonts/cjk-jp?v=2',
  },
  'cjk-kr': {
    family: 'EzcvCjkKr',
    src: '/api/fonts/cjk-kr?v=2',
  },
};

const HANGUL_REGEX = /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF]/;
const KANA_REGEX = /[\u3040-\u309F\u30A0-\u30FF\u31F0-\u31FF]/;
const HAN_REGEX = /[\u4E00-\u9FFF\u3400-\u4DBF]/;

/**
 * Resolves which CJK font pack (if any) is required for a PDF document based on
 * explicit `preferredDocLang` or actual CJK characters present in the text.
 */
export function detectCjkFontPack(
  text: string,
  preferredDocLang?: AppLocale
): CjkFontPackId | null {
  if (preferredDocLang === 'zh-CN') return 'cjk-sc';
  if (preferredDocLang === 'zh-TW') return 'cjk-tc';
  if (preferredDocLang === 'ja') return 'cjk-jp';
  if (preferredDocLang === 'ko') return 'cjk-kr';

  if (HANGUL_REGEX.test(text)) return 'cjk-kr';
  if (KANA_REGEX.test(text)) return 'cjk-jp';
  if (HAN_REGEX.test(text)) return 'cjk-sc';
  return null;
}

/** Every file the engine registers; it loads them itself, so they never pass through the page. */
function fontRegistrations(category: PdfFontCategory, cjkPack: CjkFontPackId | null): FontRegistration[] {
  const latin = FONT_FILE_MAP[category];
  const fonts: FontRegistration[] = latin.files.map((file) => ({ family: latin.family, ...file }));
  return cjkPack ? [...fonts, ...cjkRegistrations(cjkPack, CJK_PACK_MAP[cjkPack].src)] : fonts;
}

/**
 * A pack holds one weight, and the engine takes that for bold text by itself. For italic text it
 * draws nothing unless the pack is registered for it too. Each registration costs a parse of 10 to
 * 18 MB with every page, so there are no more than these.
 */
export function cjkRegistrations(pack: CjkFontPackId, src: string): FontRegistration[] {
  const family = CJK_PACK_FAMILIES[pack];
  return [
    { family, src, fontWeight: 'normal', fontStyle: 'normal' },
    { family, src, fontWeight: 'normal', fontStyle: 'italic' },
  ];
}

export function combinedPdfFonts(
  category: PdfFontCategory,
  cjkPack: CjkFontPackId | null
): { fontFamily: string; fonts: FontRegistration[] } {
  const { family } = FONT_FILE_MAP[category];
  return {
    fontFamily: cjkPack ? `${family}, ${CJK_PACK_FAMILIES[cjkPack]}` : family,
    fonts: fontRegistrations(category, cjkPack),
  };
}

const pageOrigin = () => (typeof window === 'undefined' ? '' : (window.location?.origin ?? ''));

/** Loads the engine in the background, and the fonts once it is known which (best-effort). */
export function warmPdfEngine(category?: PdfFontCategory, cjkPack: CjkFontPackId | null = null): void {
  if (typeof window === 'undefined') return;
  const fonts = category ? fontRegistrations(category, cjkPack) : [];
  warmPdfWorker(pageOrigin(), [...new Set(fonts.map(({ src }) => String(src)))]);
}

const toPdfBlob = (pdf: Uint8Array) => new Blob([pdf as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });

/** `signal` drops a document that still waits for its turn. */
export async function renderElementToPdfBlob(element: ReactElement, signal?: AbortSignal): Promise<Blob> {
  const { serialize } = await import('@formepdf/react');
  const doc = serialize(element) as unknown as Record<string, unknown>;
  const { pdf } = await drawPdf({ doc, origin: pageOrigin(), hasLayout: false }, signal);
  return toPdfBlob(pdf);
}

interface FormeSourceMapGlobal {
  __formeSourceMap?: WeakMap<object, FormeSourceLocation>;
}

export async function renderElementToPdfWithPageMap(
  element: ReactElement,
  options: { embedData?: unknown; signal?: AbortSignal } = {}
): Promise<{ blob: Blob; pageMap: PageMap }> {
  const { serialize } = await import('@formepdf/react');

  const { sourceMap, fieldStyles } = collectFormeSourceAndFieldMap(element);
  const g = globalThis as FormeSourceMapGlobal;
  const prevSourceMap = g.__formeSourceMap;

  let doc: unknown;
  try {
    g.__formeSourceMap = sourceMap;
    doc = serialize(element);
  } finally {
    g.__formeSourceMap = prevSourceMap;
  }

  const { pdf, layout } = await drawPdf(
    { doc: doc as Record<string, unknown>, origin: pageOrigin(), hasLayout: true, embedData: options.embedData },
    options.signal
  );
  return { blob: toPdfBlob(pdf), pageMap: extractPageMap(layout!, fieldStyles) };
}
