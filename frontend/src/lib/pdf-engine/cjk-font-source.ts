/**
 * @file cjk-font-source.ts
 * @description Fetches the Chinese, Japanese and Korean fonts for the server. They are pinned: one
 * release of their packages, and only the very file whose hash is written here is ever passed on.
 */

import { createHash } from 'node:crypto';

type CjkPack = 'cjk-sc' | 'cjk-tc' | 'cjk-jp' | 'cjk-kr';
/** Each weight is a file of its own: in a variable font the engine only sees the thinnest. */
export type CjkFontFile = CjkPack | `${CjkPack}-bold`;

/**
 * To take a newer font: change the release and the hashes, and in `forme-client` the `?v=` that
 * browsers and the CDN keep the font under.
 */
const RELEASE = '0.4.4';

export interface FontSource {
  urls: readonly string[];
  sha256: string;
}

const source = (script: 'SC' | 'TC' | 'JP' | 'KR', weight: '400Regular' | '700Bold', sha256: string): FontSource => {
  const file = `@expo-google-fonts/noto-sans-${script.toLowerCase()}@${RELEASE}/${weight}/NotoSans${script}_${weight}.ttf`;
  return { urls: [`https://cdn.jsdelivr.net/npm/${file}`, `https://unpkg.com/${file}`], sha256 };
};

const FONT_SOURCES: Record<CjkFontFile, FontSource> = {
  'cjk-sc': source('SC', '400Regular', 'd45f67f0a7c0ca3f256950777ce6a61cc7ce5f9696d02900cbbaac25f8aa7d16'),
  'cjk-sc-bold': source('SC', '700Bold', '9a38ae0ab28cd5a256f9ea8e00dedc688aac17f7915fcb000572990afa956b96'),
  'cjk-tc': source('TC', '400Regular', 'add35d53f70727657b4509531677c4e3712b67df3d54661efdee5d3a0c16d954'),
  'cjk-tc-bold': source('TC', '700Bold', 'ed4ae6ed781e34d0beee896e9be5d835a938ac7adabbcc1b6b6904290006f372'),
  'cjk-jp': source('JP', '400Regular', '6255ea4692e97ef27330304fb96fd650f9111f868cd585fcf2802d42823930e5'),
  'cjk-jp-bold': source('JP', '700Bold', '7c03e14d8a03e8f5181dbd130712d51e4ae01ac648cbd59442ae8b16c0951835'),
  'cjk-kr': source('KR', '400Regular', 'b4a747e78805bc25b610dcfc3003cb5fb2e2ec034763774b24216ed15889eef4'),
  'cjk-kr-bold': source('KR', '700Bold', 'c76f806dc46b8e7981410cb083801f7f124b7f8bc0d181cdae80e78f16d0e9cc'),
};

/** For the up to 11 MB of one font, from one source. */
const TIMEOUT_MS = 20_000;

export const isCjkFontFile = (name: string): name is CjkFontFile => Object.hasOwn(FONT_SOURCES, name);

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
  const loads = new Map<CjkFontFile, Promise<ArrayBuffer>>();
  return (file: CjkFontFile): Promise<ArrayBuffer> => {
    let load = loads.get(file);
    if (!load) {
      load = fetchFont(sources[file], timeoutMs);
      loads.set(file, load);
      load.catch(() => loads.delete(file));
    }
    return load;
  };
}
