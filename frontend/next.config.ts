/**
 * @file next.config.ts
 * @description Production-ready Next.js configuration with standalone output (src/proxy.ts adds the CSP and HSTS).
 */
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

import { STATIC_SECURITY_HEADERS } from './src/lib/security/csp.ts';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/**
 * Local/compose only: the browser calls the Go API same-origin at /api/v1 (and agents at /mcp),
 * so Next forwards those paths to the backend when BACKEND_REWRITE_ORIGIN is set at build time.
 * On Vercel it is unset because Services route these paths before Next.
 */
const backendRewriteOrigin = process.env.BACKEND_REWRITE_ORIGIN?.trim().replace(/\/+$/, '');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'standalone',

  async headers() {
    const keep = (source: string, value: string, versioned = false) => ({
      source,
      ...(versioned ? { has: [{ type: 'query' as const, key: 'v' }] } : {}),
      headers: [{ key: 'Cache-Control', value }],
    });
    return [
      {
        source: '/:path*',
        headers: Object.entries(STATIC_SECURITY_HEADERS).map(([key, value]) => ({ key, value })),
      },
      // Next's own answer for files in public/ is to ask again every time.
      keep('/forme_bg.wasm', 'public, max-age=31536000, immutable', true),
      keep('/pdf.worker.min.mjs', 'public, max-age=31536000, immutable', true),
      // Without a version in their address, but these files do not change.
      keep('/fonts/:file', 'public, max-age=2592000, stale-while-revalidate=31536000'),
    ];
  },

  async rewrites() {
    if (!backendRewriteOrigin) return [];
    return [
      { source: '/api/v1/:path*', destination: `${backendRewriteOrigin}/api/v1/:path*` },
      { source: '/mcp', destination: `${backendRewriteOrigin}/mcp` },
    ];
  },

  experimental: {
    agentUpgrade: 'security',
    // Also for the rewrites above. The default of 30 s ends before a slow AI has answered.
    proxyTimeout: 120_000,
  },

  images: {
    // Vercel Services (beta) does not route /_next/image to the Next.js service (it returns 404),
    // so images are served as the static files they already are (small pre-sized webp previews).
    unoptimized: true,
    remotePatterns: [],
  },
};

export default withNextIntl(nextConfig);
