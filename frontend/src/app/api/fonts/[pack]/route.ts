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
  } catch {
    return NextResponse.json({ error: 'Font unavailable' }, { status: 502 });
  }

  return new NextResponse(bytes, {
    status: 200,
    headers: {
      'Content-Type': 'font/ttf',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
