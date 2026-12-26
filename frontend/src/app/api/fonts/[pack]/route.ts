import { NextResponse } from 'next/server';
import {
  isCjkFontFile,
  loadCjkFontBuffer,
} from '@/lib/pdf-engine/cjk-font-loader.server';

export async function GET(
  _req: Request,
  context: { params: Promise<{ pack: string }> }
) {
  const { pack } = await context.params;
  if (!isCjkFontFile(pack)) {
    return NextResponse.json({ error: 'Unknown font pack' }, { status: 404 });
  }

  let bytes: ArrayBuffer;
  try {
    bytes = await loadCjkFontBuffer(pack);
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
