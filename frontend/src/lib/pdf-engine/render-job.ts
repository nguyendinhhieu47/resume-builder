/**
 * @file render-job.ts
 * @description Turns a serialized document into a PDF: loads the engine and the fonts, and draws.
 * Runs in the PDF worker, or in the page where a worker cannot start.
 */

import type { LayoutInfo } from '@formepdf/core';

import { PDF_ENGINE_PATH } from '../static-files.ts';

export interface PdfJob {
  /** What `serialize` of `@formepdf/react` gives; the fonts in it are addresses on our site. */
  doc: Record<string, unknown>;
  /** The page's own, because an address without it means nothing in a worker. */
  origin: string;
  hasLayout: boolean;
  /** Stored in the file, for a later import. */
  embedData?: unknown;
}

export interface PdfResult {
  pdf: Uint8Array;
  layout?: LayoutInfo;
}

const CJK_FONT_PATH = '/api/fonts/cjk-';
const CJK_CACHE_NAME = 'ezcv-cjk-fonts-v3';
const LEGACY_CJK_CACHE_NAMES = ['ezcv-cjk-fonts-v1', 'ezcv-cjk-fonts-v2'];
const MIN_CJK_FONT_BYTES = 500_000;
let purgedLegacyCache = false;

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

async function fetchFontBufferWithBrowserCache(path: string, origin: string): Promise<ArrayBuffer> {
  const url = origin + path;
  const isCjkFontRequest = path.startsWith(CJK_FONT_PATH);
  const validateBuffer = (buf: ArrayBuffer): ArrayBuffer => {
    if (isCjkFontRequest && buf.byteLength < MIN_CJK_FONT_BYTES) {
      throw new Error(`Invalid or truncated CJK font payload (${buf.byteLength} bytes) for ${url}`);
    }
    return buf;
  };

  if (typeof caches !== 'undefined' && isCjkFontRequest) {
    try {
      if (!purgedLegacyCache) {
        purgedLegacyCache = true;
        for (const name of LEGACY_CJK_CACHE_NAMES) void caches.delete(name).catch(() => {});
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

function loadFontDataUri(path: string, origin: string): Promise<string> {
  const cached = fontDataUriCache.get(path);
  if (cached) return cached;
  const p = fetchFontBufferWithBrowserCache(path, origin)
    .then((buf) => `data:font/ttf;base64,${arrayBufferToBase64(buf)}`)
    .catch((err) => {
      fontDataUriCache.delete(path);
      throw err;
    });
  fontDataUriCache.set(path, p);
  return p;
}

async function loadEngineModule(origin: string): Promise<WebAssembly.Module> {
  const response = await fetch(origin + PDF_ENGINE_PATH);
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
export async function getFormeEngine(origin = '') {
  if (!wasmReadyPromise) {
    wasmReadyPromise = Promise.all([import('@formepdf/core/worker'), loadEngineModule(origin)])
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


/** The document with its fonts in it. Without its Chinese, Japanese or Korean font it is still drawn. */
async function withFonts(doc: PdfJob['doc'], origin: string): Promise<PdfJob['doc']> {
  const fonts = (doc.fonts ?? []) as { src: string }[];
  const loaded = await Promise.all(
    fonts.map(async (font) => {
      try {
        return { ...font, src: await loadFontDataUri(font.src, origin) };
      } catch (error) {
        if (font.src.startsWith(CJK_FONT_PATH)) return null;
        throw error;
      }
    }),
  );
  return { ...doc, fonts: loaded.filter((font) => font !== null) };
}

export async function runPdfJob({ doc, origin, hasLayout, embedData }: PdfJob): Promise<PdfResult> {
  const [forme, whole] = await Promise.all([getFormeEngine(origin), withFonts(doc, origin)]);
  const options = embedData === undefined ? undefined : { embedData };
  if (!hasLayout) return { pdf: await forme.renderSerializedDoc(whole, options) };
  const { pdf, layout } = await forme.renderSerializedDocWithLayout(whole, options);
  return { pdf, layout };
}

/** Best-effort: whoever draws next tries again and reports what is wrong. */
export function warmPdfJob(origin: string, fonts: readonly string[]): void {
  void getFormeEngine(origin).catch(() => {});
  for (const font of fonts) void loadFontDataUri(font, origin).catch(() => {});
}
