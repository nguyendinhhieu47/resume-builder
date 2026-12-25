/**
 * @file next.config.ts
 * @description Production-ready Next.js configuration with standalone output (CSP and security headers live in src/proxy.ts).
 */
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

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
