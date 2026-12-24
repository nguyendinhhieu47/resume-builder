/**
 * @file forme-client.ts
 * @description Client-side Rust/WASM PDF engine powered by `@formepdf/core/worker` & `@formepdf/react`.
 *
 * Preloads & caches local Vietnamese-capable TTF fonts as `data:font/ttf;base64,...`, and
 * lazily fetches & caches CJK font packs (`/api/fonts/cjk-*`) only when CV content or
 * document language uses Chinese, Japanese, or Korean.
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

const CJK_CACHE_NAME = 'ezcv-cjk-fonts-v2';
const LEGACY_CJK_CACHE_NAME = 'ezcv-cjk-fonts-v1';
const MIN_CJK_FONT_BYTES = 500_000;
let purgedLegacyCache = false;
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

const fontDataUriCache = new Map<string, Promise<string>>();
let wasmReadyPromise: Promise<typeof import('@formepdf/core/worker')> | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function fetchFontBufferWithBrowserCache(url: string): Promise<ArrayBuffer> {
  const isCjkFontRequest = url.startsWith('/api/fonts/cjk-');
  const validateBuffer = (buf: ArrayBuffer): ArrayBuffer => {
    if (isCjkFontRequest && buf.byteLength < MIN_CJK_FONT_BYTES) {
      throw new Error(`Invalid or truncated CJK font payload (${buf.byteLength} bytes) for ${url}`);
    }
    return buf;
  };

  if (typeof caches !== 'undefined' && url.startsWith('/api/fonts/')) {
    try {
      if (!purgedLegacyCache) {
        purgedLegacyCache = true;
        void caches.delete(LEGACY_CJK_CACHE_NAME).catch(() => {});
      }
      const cache = await caches.open(CJK_CACHE_NAME);
      const cachedRes = await cache.match(url);
      if (cachedRes && cachedRes.ok) {
        const cachedBuf = await cachedRes.arrayBuffer();
        if (!isCjkFontRequest || cachedBuf.byteLength >= MIN_CJK_FONT_BYTES) {
          return cachedBuf;
        }
        await cache.delete(url);
      }
      const networkRes = await fetch(url);
      if (!networkRes.ok) {
        throw new Error(`Failed to load font ${url}`);
      }
      const cloneForCache = networkRes.clone();
      const networkBuf = validateBuffer(await networkRes.arrayBuffer());
      await cache.put(url, cloneForCache);
      return networkBuf;
    } catch {
      // Fall through to plain fetch if CacheStorage is restricted
    }
  }

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load font ${url}`);
  return validateBuffer(await res.arrayBuffer());
}

function loadFontDataUri(url: string): Promise<string> {
  const cached = fontDataUriCache.get(url);
  if (cached) return cached;
  const p = fetchFontBufferWithBrowserCache(url)
    .then((buf) => `data:font/ttf;base64,${arrayBufferToBase64(buf)}`)
    .catch((err) => {
      fontDataUriCache.delete(url);
      throw err;
    });
  fontDataUriCache.set(url, p);
  return p;
}

export async function getFormeFontPack(
  category: PdfFontCategory
): Promise<{ family: string; fonts: FontRegistration[] }> {
  const entry = FONT_FILE_MAP[category];
  const fonts = await Promise.all(
    entry.files.map(async (f) => ({
      family: entry.family,
      src: await loadFontDataUri(f.src),
      fontWeight: f.fontWeight,
      fontStyle: f.fontStyle,
    }))
  );
  return { family: entry.family, fonts };
}

export async function getFormeCjkFontPack(
  packId: CjkFontPackId
): Promise<{ family: string; fonts: FontRegistration[] }> {
  const entry = CJK_PACK_MAP[packId];
  const src = await loadFontDataUri(entry.src);
  return {
    family: entry.family,
    fonts: [
      { family: entry.family, src, fontWeight: 'normal', fontStyle: 'normal' },
      { family: entry.family, src, fontWeight: 'bold', fontStyle: 'normal' },
      { family: entry.family, src, fontWeight: 'normal', fontStyle: 'italic' },
      { family: entry.family, src, fontWeight: 'bold', fontStyle: 'italic' },
    ],
  };
}

export async function resolveCombinedPdfFonts(
  category: PdfFontCategory,
  cjkPack: CjkFontPackId | null
): Promise<{ fontFamily: string; fonts: FontRegistration[] }> {
  const latinPromise = getFormeFontPack(category);
  const cjkPromise = cjkPack
    ? getFormeCjkFontPack(cjkPack).catch(() => null)
    : Promise.resolve(null);

  const [latin, cjk] = await Promise.all([latinPromise, cjkPromise]);
  if (!cjk) {
    return { fontFamily: latin.family, fonts: latin.fonts };
  }
  return {
    fontFamily: `${latin.family}, ${cjk.family}`,
    fonts: [...latin.fonts, ...cjk.fonts],
  };
}

async function loadEngineModule(): Promise<WebAssembly.Module> {
  const response = await fetch('/forme_bg.wasm');
  if (!response.ok) throw new Error(`Failed to load the PDF engine (${response.status})`);
  // Compiling while it downloads needs the right type; `application/octet-stream` works too.
  return response.headers.get('Content-Type')?.startsWith('application/wasm')
    ? WebAssembly.compileStreaming(response)
    : WebAssembly.compile(await response.arrayBuffer());
}

/**
 * The engine, loaded once. Its `init` remembers a failure for ever, so it only gets a file that has
 * arrived and compiled; until then a failed attempt is forgotten and the next call tries again.
 */
export async function getFormeEngine() {
  if (!wasmReadyPromise) {
    wasmReadyPromise = Promise.all([import('@formepdf/core/worker'), loadEngineModule()])
      .then(async ([forme, module]) => {
        await forme.init(module);
        return forme;
      })
      .catch((err) => {
        wasmReadyPromise = null;
        throw err;
      });
  }
  return wasmReadyPromise;
}

/**
 * Warms up the singleton WASM PDF engine and font pack in the background (best-effort).
 */
export function warmPdfEngine(
  fontCategory: PdfFontCategory = 'serif',
  cjkPack?: CjkFontPackId | null
): void {
  if (typeof window === 'undefined') return;
  void getFormeEngine().catch(() => {});
  void getFormeFontPack(fontCategory).catch(() => {});
  if (cjkPack) {
    void getFormeCjkFontPack(cjkPack).catch(() => {});
  }
}

export async function renderElementToPdfBlob(element: ReactElement): Promise<Blob> {
  const forme = await getFormeEngine();
  const pdfBytes = await forme.renderDocument(element);
  return new Blob([pdfBytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
}

interface FormeSourceMapGlobal {
  __formeSourceMap?: WeakMap<object, FormeSourceLocation>;
}

export async function renderElementToPdfWithPageMap(
  element: ReactElement,
  options?: { embedData?: unknown }
): Promise<{ blob: Blob; pageMap: PageMap }> {
  const [{ serialize }, forme] = await Promise.all([
    import('@formepdf/react'),
    getFormeEngine(),
  ]);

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

  const renderOpts =
    options?.embedData !== undefined ? { embedData: options.embedData } : undefined;
  const result = await forme.renderSerializedDocWithLayout(
    doc as Record<string, unknown>,
    renderOpts
  );
  return {
    blob: new Blob([result.pdf as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }),
    pageMap: extractPageMap(result.layout, fieldStyles),
  };
}
