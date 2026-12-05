import { NextResponse } from 'next/server';

type CanonicalCjkPack = 'cjk-sc' | 'cjk-tc' | 'cjk-jp' | 'cjk-kr';

interface FontPackTarget {
  primaryUrl: string;
  fallbackUrl: string;
}

const FONT_PACK_TARGETS: Record<CanonicalCjkPack, FontPackTarget> = {
  'cjk-sc': {
    primaryUrl:
      'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf',
    fallbackUrl:
      'https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf',
  },
  'cjk-tc': {
    primaryUrl:
      'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/notosanstc/NotoSansTC%5Bwght%5D.ttf',
    fallbackUrl:
      'https://raw.githubusercontent.com/google/fonts/main/ofl/notosanstc/NotoSansTC%5Bwght%5D.ttf',
  },
  'cjk-jp': {
    primaryUrl:
      'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/notosansjp/NotoSansJP%5Bwght%5D.ttf',
    fallbackUrl:
      'https://raw.githubusercontent.com/google/fonts/main/ofl/notosansjp/NotoSansJP%5Bwght%5D.ttf',
  },
  'cjk-kr': {
    primaryUrl:
      'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/notosanskr/NotoSansKR%5Bwght%5D.ttf',
    fallbackUrl:
      'https://raw.githubusercontent.com/google/fonts/main/ofl/notosanskr/NotoSansKR%5Bwght%5D.ttf',
  },
};

const PACK_ALIASES: Record<string, CanonicalCjkPack> = {
  'cjk-sc': 'cjk-sc',
  'cjk-sc-regular': 'cjk-sc',
  'cjk-sc-bold': 'cjk-sc',
  'cjk-tc': 'cjk-tc',
  'cjk-tc-regular': 'cjk-tc',
  'cjk-tc-bold': 'cjk-tc',
  'cjk-jp': 'cjk-jp',
  'cjk-jp-regular': 'cjk-jp',
  'cjk-jp-bold': 'cjk-jp',
  'cjk-kr': 'cjk-kr',
  'cjk-kr-regular': 'cjk-kr',
  'cjk-kr-bold': 'cjk-kr',
};

const MIN_CJK_FONT_BYTES = 500_000;
const fontBufferCache = new Map<CanonicalCjkPack, ArrayBuffer>();

function isValidTrueTypeCjkBuffer(bytes: ArrayBuffer): boolean {
  if (bytes.byteLength < MIN_CJK_FONT_BYTES) return false;
  const view = new Uint8Array(bytes, 0, 4);
  return view[0] === 0x00 && view[1] === 0x01 && view[2] === 0x00 && view[3] === 0x00;
}

async function fetchValidTtf(url: string): Promise<ArrayBuffer | null> {
  const res = await fetch(url);
  if (!res.ok) return null;
  const bytes = await res.arrayBuffer();
  return isValidTrueTypeCjkBuffer(bytes) ? bytes : null;
}

async function fetchFontBytes(target: FontPackTarget): Promise<ArrayBuffer> {
  const primary = await fetchValidTtf(target.primaryUrl);
  if (primary) return primary;

  const fallback = await fetchValidTtf(target.fallbackUrl);
  if (fallback) return fallback;

  throw new Error(`Unable to fetch valid TrueType CJK font from ${target.primaryUrl}`);
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ pack: string }> }
) {
  const { pack } = await context.params;
  const canonicalPack = PACK_ALIASES[pack];
  if (!canonicalPack) {
    return NextResponse.json({ error: 'Unknown font pack' }, { status: 404 });
  }

  const target = FONT_PACK_TARGETS[canonicalPack];
  let bytes = fontBufferCache.get(canonicalPack);
  if (!bytes) {
    try {
      bytes = await fetchFontBytes(target);
      fontBufferCache.set(canonicalPack, bytes);
    } catch {
      return NextResponse.json({ error: 'Font unavailable' }, { status: 502 });
    }
  }

  return new NextResponse(bytes, {
    status: 200,
    headers: {
      'Content-Type': 'font/ttf',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
