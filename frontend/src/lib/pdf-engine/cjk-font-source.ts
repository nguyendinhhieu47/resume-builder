/**
 * @file cjk-font-source.ts
 * @description Fetches the Chinese, Japanese and Korean fonts for the server. They are pinned: one
 * commit of google/fonts, and only the very file whose hash is written here is ever passed on.
 */

import { createHash } from 'node:crypto';

export type CanonicalCjkPack = 'cjk-sc' | 'cjk-tc' | 'cjk-jp' | 'cjk-kr';

/**
 * To take a newer font: change the commit and the hashes, and in `forme-client` the `?v=` that
 * browsers and the CDN keep the font under.
 */
const COMMIT = 'd50d12f162efc7bde4ce60f64b03949c56c9f317';

export interface FontSource {
  urls: readonly string[];
  sha256: string;
}

const source = (file: string, sha256: string): FontSource => ({
  urls: [
    `https://cdn.jsdelivr.net/gh/google/fonts@${COMMIT}/ofl/${file}`,
    // Also the only one that has the Simplified Chinese font: jsDelivr refuses it for its size.
    `https://raw.githubusercontent.com/google/fonts/${COMMIT}/ofl/${file}`,
  ],
  sha256,
});

const FONT_SOURCES: Record<CanonicalCjkPack, FontSource> = {
  'cjk-sc': source('notosanssc/NotoSansSC%5Bwght%5D.ttf', 'a3041811a78c361b1de50f953c805e0244951c21c5bd412f7232ef0d899af0da'),
  'cjk-tc': source('notosanstc/NotoSansTC%5Bwght%5D.ttf', '864727d210d54f2537bbe23b3a839436c3992af72de9322af5270897246bd44f'),
  'cjk-jp': source('notosansjp/NotoSansJP%5Bwght%5D.ttf', 'c2f3b4d463500a2ddcd3849cded1fceeb9fd6d1c32e6cbecd568453ba50fc68f'),
  'cjk-kr': source('notosanskr/NotoSansKR%5Bwght%5D.ttf', '194018e6b2b293a7964f037b25c0249ce1418bc9ab3c971060a03aa57861e252'),
};

/** For the up to 18 MB of one font, from one source. */
const TIMEOUT_MS = 20_000;

const PACK_ALIASES = new Map<string, CanonicalCjkPack>(
  (Object.keys(FONT_SOURCES) as CanonicalCjkPack[]).flatMap((pack) =>
    [pack, `${pack}-regular`, `${pack}-bold`].map((alias) => [alias, pack] as const),
  ),
);

export function resolveCjkPackAlias(pack: string): CanonicalCjkPack | null {
  return PACK_ALIASES.get(pack) ?? null;
}

async function fetchFont({ urls, sha256 }: FontSource, timeoutMs: number): Promise<ArrayBuffer> {
  const problems: string[] = [];
  for (const url of urls) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) throw new Error(`answered ${response.status}`);
      const bytes = await response.arrayBuffer();
      if (createHash('sha256').update(new Uint8Array(bytes)).digest('hex') !== sha256) throw new Error('is another file');
      return bytes;
    } catch (error) {
      problems.push(`${url}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new Error(`No source gave the font. ${problems.join('; ')}`);
}

/** Loads each font once, also for those who ask while it is on its way. A failure is tried again. */
export function createCjkFontLoader(sources = FONT_SOURCES, timeoutMs = TIMEOUT_MS) {
  const loads = new Map<CanonicalCjkPack, Promise<ArrayBuffer>>();
  return (pack: CanonicalCjkPack): Promise<ArrayBuffer> => {
    let load = loads.get(pack);
    if (!load) {
      load = fetchFont(sources[pack], timeoutMs);
      loads.set(pack, load);
      load.catch(() => loads.delete(pack));
    }
    return load;
  };
}
