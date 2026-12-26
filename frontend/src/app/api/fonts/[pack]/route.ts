import { NextResponse } from 'next/server';
import {
  loadCjkFontBuffer,
  resolveCjkPackAlias,
} from '@/lib/pdf-engine/cjk-font-loader.server';

export async function GET(
  _req: Request,
  context: { params: Promise<{ pack: string }> }
) {
  const { pack } = await context.params;
  const canonicalPack = resolveCjkPackAlias(pack);
  if (!canonicalPack) {
    return NextResponse.json({ error: 'Unknown font pack' }, { status: 404 });
  }

  let bytes: ArrayBuffer;
  try {
    bytes = await loadCjkFontBuffer(canonicalPack);
  } catch (error) {
    console.error('[fonts]', error);
    return NextResponse.json({ error: 'Font unavailable' }, { status: 502 });
  }

  // As a stream: Vercel refuses other answers over 4.5 MB, and its CDN does not keep them.
  return new NextResponse(new Blob([bytes]).stream(), {
    status: 200,
    headers: {
      'Content-Type': 'font/ttf',
      'Content-Length': String(bytes.byteLength),
      'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
    },
  });
}
