import { NextResponse } from 'next/server';

import { getJwtSecretBytes } from '@/lib/auth/jwt-secret';
import {
  deriveInternalRenderToken,
  verifyInternalRenderToken,
} from '@/lib/pdf-engine/internal-render-helpers';
import {
  renderDocumentPdfOnServer,
  type ServerPdfRenderRequest,
} from '@/lib/pdf-engine/server-pdf-renderer.server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_RENDER_PAYLOAD_BYTES = 2 * 1024 * 1024;

export async function POST(request: Request) {
  const expectedToken = deriveInternalRenderToken(
    process.env.INTERNAL_RENDER_SECRET || '',
    new TextDecoder().decode(getJwtSecretBytes())
  );
  if (!expectedToken) {
    return NextResponse.json(
      { code: 'RENDER_NOT_CONFIGURED', message: 'Internal PDF renderer secret is not configured' },
      { status: 503 }
    );
  }

  const providedToken = request.headers.get('x-internal-render-token');
  if (!verifyInternalRenderToken(providedToken, expectedToken)) {
    return NextResponse.json(
      { code: 'UNAUTHORIZED', message: 'Invalid internal render token' },
      { status: 401 }
    );
  }

  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader) {
    const len = Number(contentLengthHeader);
    if (Number.isFinite(len) && len > MAX_RENDER_PAYLOAD_BYTES) {
      return NextResponse.json(
        { code: 'PAYLOAD_TOO_LARGE', message: 'Render payload exceeds 2MB limit' },
        { status: 413 }
      );
    }
  }

  let bodyText: string;
  try {
    const rawBuf = await request.arrayBuffer();
    if (rawBuf.byteLength > MAX_RENDER_PAYLOAD_BYTES) {
      return NextResponse.json(
        { code: 'PAYLOAD_TOO_LARGE', message: 'Render payload exceeds 2MB limit' },
        { status: 413 }
      );
    }
    bodyText = new TextDecoder().decode(rawBuf);
  } catch {
    return NextResponse.json(
      { code: 'INVALID_REQUEST', message: 'Failed to read render request body' },
      { status: 400 }
    );
  }

  let payload: ServerPdfRenderRequest;
  try {
    const parsed = JSON.parse(bodyText);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Expected object');
    }
    payload = parsed as ServerPdfRenderRequest;
  } catch {
    return NextResponse.json(
      { code: 'INVALID_JSON', message: 'Render payload must be valid JSON' },
      { status: 400 }
    );
  }

  try {
    const { pdf, filename } = await renderDocumentPdfOnServer(payload);
    return new NextResponse(Buffer.from(pdf), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('[Internal PDF Render Error]:', error);
    return NextResponse.json(
      { code: 'PDF_RENDER_FAILED', message: 'Failed to render document to PDF' },
      { status: 500 }
    );
  }
}
